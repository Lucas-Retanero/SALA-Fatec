<?php
namespace App\Services;

use App\Database\Database;
use App\Http\Erro;
use App\Http\Pedido;
use App\utils\Auth;

/** Todas as regras de reserva: o que pode, criar, cancelar e decidir. */
class Agenda
{
    private const MAX_HORARIOS = 40;
    private const MAX_OCORRENCIAS = 300;

    /**
     * Expande os horários pedidos (com repetição semanal) e diz, um a um,
     * se estão livres. Não grava nada.
     */
    public static function avaliar(array $slots, ?string $repetirAte, array $autor, int $intervalo = 1): array
    {
        if (!$slots || count($slots) > self::MAX_HORARIOS) {
            throw new Erro(422, 'Escolha de 1 a ' . self::MAX_HORARIOS . ' horários.');
        }
        $admin = Auth::ehAdmin($autor);
        $regras = Regras::todas();
        $semestres = Database::linhas('SELECT inicio, fim FROM semestre');
        $restritas = $admin ? [] : self::salasVetadas($autor['id']);
        $minimo = $admin ? 0 : (int) $regras['antecedencia_min_horas'];
        $hoje = date('Y-m-d');
        $limite = date('Y-m-d', strtotime('+' . ($admin ? 400 : $regras['antecedencia_max_dias']) . ' days'));

        $pedidos = [];
        foreach ($slots as $s) {
            if (!is_array($s)) {
                throw new Erro(422, 'Horário inválido.');
            }
            $data = Pedido::data($s['data'] ?? null);
            $lab = (int) ($s['id_laboratorio'] ?? 0);
            $periodo = (int) ($s['id_periodo'] ?? 0);
            $pedidos["$lab|$data|$periodo"] = [$lab, $data, $periodo];

            if ($repetirAte !== null) {
                if ($repetirAte < $data) {
                    throw new Erro(422, 'A repetição precisa terminar depois da primeira data.');
                }
                $fim = min($repetirAte, $limite);
                if (!$admin && $regras['max_repeticoes'] > 0) {
                    $fim = min($fim, date('Y-m-d', strtotime("$data +" . ($regras['max_repeticoes'] - 1) . ' weeks')));
                }
                $pular = $intervalo === 2 ? 2 : 1;
                $proxima = function (string $d) use ($pular) {
                    for ($i = 0; $i < $pular; $i++) {
                        $d = self::somarSemana($d);
                    }
                    return $d;
                };
                for ($d = $proxima($data); $d <= $fim; $d = $proxima($d)) {
                    $pedidos["$lab|$d|$periodo"] = [$lab, $d, $periodo];
                    if (count($pedidos) > self::MAX_OCORRENCIAS) {
                        throw new Erro(422, 'Repetição longa demais. Reduza o intervalo.');
                    }
                }
            }
        }

        $labs = array_column(Database::linhas('SELECT id, nome, ativo, manutencao FROM laboratorio'), null, 'id');
        $periodos = array_column(Database::linhas('SELECT * FROM periodo'), null, 'id');
        $bloqueios = Database::linhas('SELECT * FROM bloqueio WHERE fim >= ?', [$hoje]);

        $ocupados = [];
        $datas = array_column($pedidos, 1);
        $consulta = 'SELECT r.id_laboratorio, r.data, r.id_periodo, u.nome FROM reserva r
                     JOIN usuario u ON u.id = r.id_usuario WHERE r.ocupa = 1 AND r.data BETWEEN ? AND ?';
        foreach (Database::linhas($consulta, [min($datas), max($datas)]) as $r) {
            $ocupados["{$r['id_laboratorio']}|{$r['data']}|{$r['id_periodo']}"] = $r['nome'];
        }

        $ocorrencias = [];
        foreach ($pedidos as $chave => [$idLab, $data, $idPeriodo]) {
            $lab = $labs[$idLab] ?? null;
            $periodo = $periodos[$idPeriodo] ?? null;
            if (!$lab || !$periodo) {
                throw new Erro(422, 'Laboratório ou período inexistente.');
            }
            $motivo = match (true) {
                !$lab['ativo'] => 'Laboratório desativado',
                $lab['manutencao'] !== '' => 'Laboratório em manutenção',
                !$periodo['ativo'] => 'Período desativado',
                !self::valeNoDia($periodo, $data) => 'Esse período não existe nesse dia',
                isset($restritas[$idLab]) => 'Sala restrita a ' . $restritas[$idLab],
                $data < $hoje => 'Data já passou',
                self::encerrado($data, $periodo['fim']) => 'Período já encerrado',
                date('N', strtotime($data)) === '7' => 'Domingo não há aula',
                $data > $limite => 'Além do limite de antecedência',
                $minimo > 0 && strtotime("$data {$periodo['inicio']}") < time() + $minimo * 3600
                    => "É preciso reservar com $minimo h de antecedência",
                !$admin && $semestres && !self::noSemestre($data, $semestres) => 'Fora do semestre letivo',
                isset($ocupados[$chave]) => 'Reservado por ' . $ocupados[$chave],
                default => self::motivoBloqueio($data, $bloqueios),
            };
            $ocorrencias[] = [
                'id_laboratorio' => $idLab,
                'laboratorio' => $lab['nome'],
                'data' => $data,
                'id_periodo' => $idPeriodo,
                'periodo' => $periodo['codigo'],
                'disponivel' => $motivo === null,
                'motivo' => $motivo,
            ];
        }
        usort($ocorrencias, fn ($a, $b) => [$a['data'], $a['id_periodo']] <=> [$b['data'], $b['id_periodo']]);
        return $ocorrencias;
    }

    public static function criar(
        array $slots,
        ?string $repetirAte,
        bool $pularConflitos,
        ?int $idDisciplina,
        string $observacao,
        array $autor,
        int $idDono,
        bool $substituir = false,
        int $intervalo = 1
    ): array {
        $ocorrencias = self::avaliar($slots, $repetirAte, $autor, $intervalo);
        // A coordenação pode tomar um horário já reservado; o dono é avisado.
        $tomar = [];
        if ($substituir && Auth::ehAdmin($autor)) {
            foreach ($ocorrencias as &$o) {
                if (!$o['disponivel'] && str_starts_with($o['motivo'], 'Reservado por ')) {
                    $tomar = [...$tomar, ...array_column(Database::linhas(
                        'SELECT id FROM reserva WHERE ocupa = 1 AND id_laboratorio = ? AND data = ? AND id_periodo = ?',
                        [$o['id_laboratorio'], $o['data'], $o['id_periodo']]
                    ), 'id')];
                    $o['disponivel'] = true;
                }
            }
            unset($o);
        }
        $livres = array_values(array_filter($ocorrencias, fn ($o) => $o['disponivel']));
        if (!$livres || (count($livres) < count($ocorrencias) && !$pularConflitos)) {
            $mensagem = count($ocorrencias) === 1 ? $ocorrencias[0]['motivo'] . '.' : 'Alguns horários não estão disponíveis.';
            throw new Erro(409, $mensagem, ['ocorrencias' => $ocorrencias]);
        }

        $admin = Auth::ehAdmin($autor);
        $regras = Regras::todas();
        if (!$admin && $regras['limite_ativas'] > 0) {
            $ativas = (int) Database::valor(
                'SELECT COUNT(*) FROM reserva WHERE id_usuario = ? AND ocupa = 1 AND data >= ?',
                [$idDono, date('Y-m-d')]
            );
            if ($ativas + count($livres) > $regras['limite_ativas']) {
                throw new Erro(422, "Limite de {$regras['limite_ativas']} reservas ativas por professor. Você tem $ativas.");
            }
        }

        $pendente = !$admin && ($regras['aprovacao'] === 'sempre'
            || ($regras['aprovacao'] === 'recorrentes' && $repetirAte !== null));
        $status = $pendente ? 'pendente' : 'aprovada';
        $serie = bin2hex(random_bytes(8));

        if ($tomar) {
            self::encerrar(self::buscar($tomar), 'cancelada', 'Substituída pela coordenação', $autor);
        }

        try {
            $ids = Database::transacao(fn () => array_map(fn ($o) => Database::inserir('reserva', [
                'serie' => $serie,
                'id_usuario' => $idDono,
                'id_laboratorio' => $o['id_laboratorio'],
                'id_periodo' => $o['id_periodo'],
                'data' => $o['data'],
                'id_disciplina' => $idDisciplina,
                'observacao' => $observacao,
                'status' => $status,
                'ocupa' => 1,
                'criado_em' => date('Y-m-d H:i:s'),
            ]), $livres));
        } catch (\PDOException $e) {
            if ((string) $e->getCode() === '23000') {
                throw new Erro(409, 'Outra pessoa acabou de reservar um desses horários. Atualize a grade.');
            }
            throw $e;
        }

        $primeira = $livres[0];
        $resumo = "{$primeira['laboratorio']}, {$primeira['periodo']}, " . self::dataBr($primeira['data'])
            . (count($ids) > 1 ? ' e mais ' . (count($ids) - 1) : '');
        if ($pendente) {
            $nome = Database::valor('SELECT nome FROM usuario WHERE id = ?', [$idDono]);
            Registro::avisarAdmins("$nome pediu $resumo.", '/aprovacoes');
        } elseif ($idDono !== $autor['id']) {
            Registro::avisar($idDono, "A coordenação reservou para você: $resumo.", '/reservas');
        }
        Registro::log($autor['id'], 'criou', 'reserva', $resumo);

        return ['ids' => $ids, 'status' => $status, 'ignoradas' => count($ocorrencias) - count($livres), '_criado' => true];
    }

    /** Troca sala, data, período ou descrição de uma reserva que ainda não passou. */
    public static function editar(int $id, array $slot, ?int $idDisciplina, string $observacao, array $autor, bool $serie = false): array
    {
        $atual = self::buscar([$id])[0];
        if (!$atual['ocupa'] || self::encerrado($atual['data'], $atual['fim'])) {
            throw new Erro(409, 'Só dá para editar reservas que ainda não passaram nem foram canceladas.');
        }
        $mudou = $slot['id_laboratorio'] !== $atual['id_laboratorio'] || $slot['data'] !== $atual['data']
            || $slot['id_periodo'] !== $atual['id_periodo'];
        $novos = ['id_disciplina' => $idDisciplina, 'observacao' => $observacao];
        $admin = Auth::ehAdmin($autor);

        if ($mudou) {
            $o = self::avaliar([$slot], null, $autor)[0];
            if (!$o['disponivel']) {
                throw new Erro(409, $o['motivo'] . '.');
            }
            $regras = Regras::todas();
            $repetida = Database::valor('SELECT COUNT(*) FROM reserva WHERE serie = ?', [$atual['serie']]) > 1;
            if (!$admin && ($regras['aprovacao'] === 'sempre' || ($regras['aprovacao'] === 'recorrentes' && $repetida))) {
                $novos['status'] = 'pendente';
            }
            $novos += $slot;
        }

        // As próximas datas da mesma série (mesma sala e horário) acompanham, se pedido.
        $irmas = [];
        if ($serie) {
            if ($slot['data'] !== $atual['data']) {
                throw new Erro(422, 'Para mudar a data, edite uma reserva de cada vez.');
            }
            $irmas = Database::linhas(
                'SELECT id, data FROM reserva WHERE serie = ? AND id_laboratorio = ? AND id_periodo = ? AND data > ? AND ocupa = 1',
                [$atual['serie'], $atual['id_laboratorio'], $atual['id_periodo'], $atual['data']]
            );
            if ($mudou && $irmas) {
                $alvos = array_map(fn ($i) => ['data' => $i['data']] + $slot, $irmas);
                foreach (self::avaliar($alvos, null, $autor) as $o) {
                    if (!$o['disponivel']) {
                        throw new Erro(409, self::dataBr($o['data']) . ": {$o['motivo']}. Nada foi alterado.");
                    }
                }
            }
        }

        try {
            Database::transacao(function () use ($id, $novos, $irmas) {
                Database::atualizar('reserva', $id, $novos);
                foreach ($irmas as $i) {
                    // Cada data continua sendo a dela.
                    Database::atualizar('reserva', (int) $i['id'], array_diff_key($novos, ['data' => 0]));
                }
            });
        } catch (\PDOException $e) {
            if ((string) $e->getCode() === '23000') {
                throw new Erro(409, 'Outra pessoa acabou de reservar esse horário. Atualize a grade.');
            }
            throw $e;
        }

        $depois = self::buscar([$id])[0];
        $resumo = "{$depois['laboratorio']}, {$depois['codigo']}, " . self::dataBr($depois['data']);
        if (($novos['status'] ?? '') === 'pendente') {
            $nome = Database::valor('SELECT nome FROM usuario WHERE id = ?', [$atual['id_usuario']]);
            Registro::avisarAdmins("$nome mudou uma reserva para $resumo.", '/aprovacoes');
        } elseif ($atual['id_usuario'] !== $autor['id']) {
            Registro::avisar($atual['id_usuario'], "A coordenação alterou sua reserva: $resumo.", '/reservas');
        }
        Registro::log($autor['id'], 'editou', 'reserva', $resumo);
        return ['status' => $depois['status']];
    }

    /** Períodos ativos que existem no dia da semana da data. */
    public static function periodosDoDia(string $data): array
    {
        $todos = Database::linhas('SELECT id, codigo, inicio, fim, dias FROM periodo WHERE ativo = 1 ORDER BY inicio');
        return array_values(array_filter($todos, fn ($p) => date('N', strtotime($data)) === '7' || self::valeNoDia($p, $data)));
    }

    public static function valeNoDia(array $periodo, string $data): bool
    {
        return in_array(date('N', strtotime($data)), explode(',', $periodo['dias']), true);
    }

    public static function noSemestre(string $data, array $semestres): bool
    {
        foreach ($semestres as $s) {
            if ($data >= $s['inicio'] && $data <= $s['fim']) {
                return true;
            }
        }
        return false;
    }

    /** Salas restritas a cursos que este professor não leciona: [id => nomes dos cursos]. */
    public static function salasVetadas(int $idUsuario): array
    {
        $meus = array_column(Database::linhas(
            'SELECT DISTINCT d.id_curso FROM usuario_disciplina u JOIN disciplina d ON d.id = u.id_disciplina
             WHERE u.id_usuario = ?', [$idUsuario]), 'id_curso');
        $salas = [];
        $liberadas = [];
        foreach (Database::linhas('SELECT lc.id_laboratorio, lc.id_curso, c.nome FROM laboratorio_curso lc
                                   JOIN curso c ON c.id = lc.id_curso ORDER BY c.nome') as $r) {
            $salas[$r['id_laboratorio']][] = $r['nome'];
            if (in_array($r['id_curso'], $meus, true)) {
                $liberadas[$r['id_laboratorio']] = true;
            }
        }
        return array_map(fn ($n) => implode(', ', $n), array_diff_key($salas, $liberadas));
    }

    public static function marcarPermitidos(array $labs, array $usuario): array
    {
        $vetadas = Auth::ehAdmin($usuario) ? [] : self::salasVetadas($usuario['id']);
        return array_map(fn ($l) => $l + ['restrita' => $vetadas[$l['id']] ?? ''], $labs);
    }

    /** Cancela reservas futuras. Com $futuras, leva junto as próximas da mesma série. */
    public static function cancelar(array $ids, bool $futuras, array $autor, string $motivo = ''): int
    {
        $reservas = self::buscar($ids);
        foreach ($reservas as $r) {
            if ($r['id_usuario'] !== $autor['id'] && !Auth::ehAdmin($autor)) {
                throw new Erro(403, 'Você só pode cancelar as suas reservas.');
            }
        }
        if ($futuras) {
            foreach ($reservas as $r) {
                $irmas = Database::linhas(
                    'SELECT id FROM reserva WHERE serie = ? AND data >= ? AND ocupa = 1',
                    [$r['serie'], $r['data']]
                );
                $ids = [...$ids, ...array_column($irmas, 'id')];
            }
            $reservas = self::buscar(array_unique($ids));
        }
        $validas = array_filter($reservas, fn ($r) => $r['ocupa'] && !self::encerrado($r['data'], $r['fim']));
        if (!$validas) {
            throw new Erro(409, 'Essas reservas já passaram ou já foram canceladas.');
        }
        self::encerrar($validas, 'cancelada', $motivo, $autor);
        return count($validas);
    }

    public static function decidir(array $ids, bool $aprovar, string $motivo, array $autor): int
    {
        $pendentes = array_filter(self::buscar($ids), fn ($r) => $r['status'] === 'pendente');
        if (!$pendentes) {
            throw new Erro(409, 'Esses pedidos já foram decididos.');
        }
        if ($aprovar) {
            $lista = array_column($pendentes, 'id');
            Database::executar(
                "UPDATE reserva SET status = 'aprovada' WHERE status = 'pendente' AND id IN (" . Database::marcas($lista) . ')',
                $lista
            );
            self::avisarDonos($pendentes, 'aprovada', $motivo, $autor);
        } else {
            self::encerrar($pendentes, 'negada', $motivo, $autor);
        }
        return count($pendentes);
    }

    /** Usado por bloqueios, manutenção e desativação: cancela em lote e avisa. */
    public static function cancelarOndeFuturas(string $condicao, array $params, string $motivo, array $autor): int
    {
        $ids = array_column(self::futuras($condicao, $params), 'id');
        if (!$ids) {
            return 0;
        }
        self::encerrar(self::buscar($ids), 'cancelada', $motivo, $autor);
        return count($ids);
    }

    /** Reservas ativas ainda não encerradas que atendem à condição (sobre a tabela reserva r). */
    public static function futuras(string $condicao, array $params): array
    {
        $linhas = Database::linhas(
            "SELECT r.id, r.data, p.fim FROM reserva r JOIN periodo p ON p.id = r.id_periodo
             WHERE r.ocupa = 1 AND r.data >= ? AND ($condicao)",
            [date('Y-m-d'), ...$params]
        );
        return array_values(array_filter($linhas, fn ($r) => !self::encerrado($r['data'], $r['fim'])));
    }

    public static function encerrado(string $data, string $fimPeriodo): bool
    {
        return "$data $fimPeriodo" <= date('Y-m-d H:i');
    }

    public static function motivoBloqueio(string $data, array $bloqueios): ?string
    {
        foreach ($bloqueios as $b) {
            if ($data >= $b['inicio'] && $data <= $b['fim']) {
                return $b['motivo'];
            }
        }
        return null;
    }

    public static function dataBr(string $data): string
    {
        return implode('/', array_reverse(explode('-', $data)));
    }

    private static function somarSemana(string $data): string
    {
        return (new \DateTimeImmutable($data))->modify('+7 days')->format('Y-m-d');
    }

    private static function buscar(array $ids): array
    {
        $ids = array_values($ids);
        if (!$ids) {
            throw new Erro(422, 'Selecione ao menos uma reserva.');
        }
        $linhas = Database::linhas(
            'SELECT r.*, p.codigo, p.fim, l.nome AS laboratorio FROM reserva r
             JOIN periodo p ON p.id = r.id_periodo JOIN laboratorio l ON l.id = r.id_laboratorio
             WHERE r.id IN (' . Database::marcas($ids) . ') ORDER BY r.data',
            $ids
        );
        if (!$linhas) {
            throw new Erro(404, 'Reserva não encontrada.');
        }
        return $linhas;
    }

    private static function encerrar(array $reservas, string $status, string $motivo, array $autor): void
    {
        $ids = array_column($reservas, 'id');
        Database::executar(
            'UPDATE reserva SET status = ?, ocupa = NULL, motivo = ? WHERE id IN (' . Database::marcas($ids) . ')',
            [$status, $motivo, ...$ids]
        );
        self::avisarDonos($reservas, $status, $motivo, $autor);
    }

    private static function avisarDonos(array $reservas, string $status, string $motivo, array $autor): void
    {
        $porDono = [];
        foreach ($reservas as $r) {
            $porDono[$r['id_usuario']][] = $r;
        }
        $verbo = ['aprovada' => 'aprovou', 'negada' => 'negou', 'cancelada' => 'cancelou'][$status];
        foreach ($porDono as $idDono => $lista) {
            $resumo = "{$lista[0]['laboratorio']}, {$lista[0]['codigo']}, " . self::dataBr($lista[0]['data'])
                . (count($lista) > 1 ? ' e mais ' . (count($lista) - 1) : '');
            if ($idDono !== $autor['id']) {
                $texto = "Reserva $status: $resumo." . ($motivo !== '' ? " Motivo: $motivo" : '');
                Registro::avisar($idDono, $texto, '/reservas');
            }
            Registro::log($autor['id'], $verbo, 'reserva', $resumo);
        }
    }
}
