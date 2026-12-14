<?php
namespace App\Controllers;

use App\Database\Database;
use App\Http\Erro;
use App\Http\Pedido;
use App\Services\Agenda;
use App\Services\Regras;
use App\utils\Auth;

class ReservaController
{
    /** Tudo o que a tela inicial precisa para um dia. */
    public function grade(Pedido $p): array
    {
        $data = Pedido::data($p->query('data', date('Y-m-d')));
        $periodos = Agenda::periodosDoDia($data);
        foreach ($periodos as &$periodo) {
            $periodo['encerrado'] = Agenda::encerrado($data, $periodo['fim']);
        }
        unset($periodo);
        $bloqueios = Database::linhas('SELECT * FROM bloqueio WHERE inicio <= ? AND fim >= ?', [$data, $data]);

        return [
            'data' => $data,
            'hoje' => date('Y-m-d'),
            'periodos' => $periodos,
            'andares' => Database::linhas('SELECT id, nome FROM andar ORDER BY ordem, nome'),
            'laboratorios' => Agenda::marcarPermitidos(LaboratorioController::carregar('l.ativo = 1'), $p->usuario),
            'ocupacoes' => self::ocupacoes('r.data = ?', [$data], $p->usuario),
            'bloqueio' => date('N', strtotime($data)) === '7'
                ? 'Domingo não há aula'
                : Agenda::motivoBloqueio($data, $bloqueios),
            'regras' => Regras::todas(),
        ];
    }

    /** Reservas que seguram horário, no formato usado pelas grades. */
    public static function ocupacoes(string $condicao, array $params, array $usuario): array
    {
        $linhas = Database::linhas(
            "SELECT r.id, r.serie, r.id_usuario, r.id_laboratorio, r.id_periodo, r.data, r.status, r.observacao, r.id_disciplina,
                    u.nome AS professor, u.ramal, d.nome AS disciplina,
                    (SELECT COUNT(*) FROM reserva s WHERE s.serie = r.serie AND s.id_laboratorio = r.id_laboratorio
                        AND s.id_periodo = r.id_periodo AND s.ocupa = 1) AS semanas
             FROM reserva r JOIN usuario u ON u.id = r.id_usuario
             LEFT JOIN disciplina d ON d.id = r.id_disciplina
             WHERE r.ocupa = 1 AND $condicao",
            $params
        );
        foreach ($linhas as &$r) {
            $r['minha'] = $r['id_usuario'] === $usuario['id'];
        }
        return $linhas;
    }

    /** Os três números que o sistema antigo mostra ao professor. */
    public function resumo(Pedido $p): array
    {
        $id = $p->usuario['id'];
        $hoje = date('Y-m-d');
        $minhas = "SELECT COUNT(*) FROM reserva WHERE id_usuario = ? AND status IN ('aprovada', 'pendente')";
        $semestre = Database::linha('SELECT inicio, fim FROM semestre WHERE inicio <= ? AND fim >= ?', [$hoje, $hoje]);
        $limite = (int) Database::valor("SELECT valor FROM config WHERE chave = 'limite_ativas'");
        return [
            'limite' => $limite ?: null,
            'total' => (int) Database::valor($minhas, [$id]),
            'semestre' => $semestre ? (int) Database::valor("$minhas AND data BETWEEN ? AND ?", [$id, $semestre['inicio'], $semestre['fim']]) : null,
            'ativas' => (int) Database::valor("$minhas AND data >= ?", [$id, $hoje]),
        ];
    }

    public function listar(Pedido $p): array
    {
        $onde = ['1 = 1'];
        $params = [];
        if ($p->query('escopo') !== 'todas' || !Auth::ehAdmin($p->usuario)) {
            $onde[] = 'r.id_usuario = ?';
            $params[] = $p->usuario['id'];
        }
        if ($status = $p->query('status')) {
            $onde[] = 'r.status = ?';
            $params[] = $status;
        }
        if ($de = $p->query('de')) {
            $onde[] = 'r.data >= ?';
            $params[] = Pedido::data($de);
        }
        if ($ate = $p->query('ate')) {
            $onde[] = 'r.data <= ?';
            $params[] = Pedido::data($ate);
        }
        $ordem = $de ? 'r.data, p.inicio' : 'r.data DESC, p.inicio';

        $linhas = Database::linhas(
            "SELECT r.id, r.serie, r.id_usuario, r.id_laboratorio, r.id_periodo, r.data, r.status, r.observacao, r.motivo, r.id_disciplina, r.criado_em, l.chave,
                    p.codigo AS periodo, p.inicio, p.fim, l.nome AS laboratorio, u.nome AS professor, d.nome AS disciplina,
                    a.nome AS andar, a.cor, a.ordem
             FROM reserva r
             JOIN periodo p ON p.id = r.id_periodo
             JOIN laboratorio l ON l.id = r.id_laboratorio
             JOIN andar a ON a.id = l.id_andar
             JOIN usuario u ON u.id = r.id_usuario
             LEFT JOIN disciplina d ON d.id = r.id_disciplina
             WHERE " . implode(' AND ', $onde) . " ORDER BY $ordem LIMIT 800",
            $params
        );
        foreach ($linhas as &$r) {
            $r['encerrada'] = Agenda::encerrado($r['data'], $r['fim']);
        }
        return $linhas;
    }

    public function previa(Pedido $p): array
    {
        return ['ocorrencias' => Agenda::avaliar(self::slots($p), self::repetirAte($p), $p->usuario, (int) $p->campo('intervalo', 1))];
    }

    public function criar(Pedido $p): array
    {
        $observacao = $p->texto('observacao', 160, false, 'observação');
        $idDisciplina = (int) $p->campo('id_disciplina', 0) ?: null;
        // Só a coordenação pode reservar em nome de outra pessoa.
        $idDono = $p->usuario['id'];
        if (Auth::ehAdmin($p->usuario) && $p->campo('id_usuario')) {
            $idDono = (int) $p->campo('id_usuario');
            if (!Database::valor('SELECT id FROM usuario WHERE id = ? AND ativo = 1', [$idDono])) {
                throw new Erro(422, 'Professor não encontrado.');
            }
        }

        self::conferirDisciplina($idDisciplina, $observacao, $idDono);

        return Agenda::criar(
            self::slots($p),
            self::repetirAte($p),
            (bool) $p->campo('pular_conflitos', false),
            $idDisciplina,
            $observacao,
            $p->usuario,
            $idDono,
            (bool) $p->campo('substituir', false),
            (int) $p->campo('intervalo', 1)
        );
    }

    public function editar(Pedido $p, int $id): array
    {
        $observacao = $p->texto('observacao', 160, false, 'observação');
        $idDisciplina = (int) $p->campo('id_disciplina', 0) ?: null;
        $dono = Database::valor('SELECT id_usuario FROM reserva WHERE id = ?', [$id])
            ?? throw new Erro(404, 'Reserva não encontrada.');
        if ($dono !== $p->usuario['id'] && !Auth::ehAdmin($p->usuario)) {
            throw new Erro(403, 'Você só pode editar as suas reservas.');
        }
        self::conferirDisciplina($idDisciplina, $observacao, $dono);
        return Agenda::editar($id, [
            'id_laboratorio' => (int) $p->campo('id_laboratorio', 0),
            'data' => Pedido::data($p->campo('data')),
            'id_periodo' => (int) $p->campo('id_periodo', 0),
        ], $idDisciplina, $observacao, $p->usuario, (bool) $p->campo('serie_futuras', false));
    }

    private static function conferirDisciplina(?int $idDisciplina, string $observacao, int $idDono): void
    {
        if ($idDisciplina && !Database::valor('SELECT id FROM disciplina WHERE id = ? AND ativo = 1', [$idDisciplina])) {
            throw new Erro(422, 'Disciplina não encontrada.');
        }
        if (!$idDisciplina && $observacao === '') {
            throw new Erro(422, 'Escolha a disciplina ou escreva uma observação.');
        }
        // Quem tem matérias cadastradas reserva com uma delas, ou como outra atividade.
        if ($idDisciplina
            && Database::valor('SELECT COUNT(*) FROM usuario_disciplina WHERE id_usuario = ?', [$idDono])
            && !Database::valor('SELECT 1 FROM usuario_disciplina WHERE id_usuario = ? AND id_disciplina = ?', [$idDono, $idDisciplina])) {
            throw new Erro(422, 'Essa disciplina não está no cadastro do professor.');
        }
    }

    public function cancelar(Pedido $p): array
    {
        $motivo = $p->texto('motivo', 200, false);
        return ['total' => Agenda::cancelar($p->ids('ids'), (bool) $p->campo('serie_futuras', false), $p->usuario, $motivo)];
    }

    public function decidir(Pedido $p): array
    {
        $decisao = $p->campo('decisao');
        if (!in_array($decisao, ['aprovar', 'negar'], true)) {
            throw new Erro(422, 'Informe aprovar ou negar.');
        }
        $motivo = $p->texto('motivo', 200, false);
        return ['total' => Agenda::decidir($p->ids('ids'), $decisao === 'aprovar', $motivo, $p->usuario)];
    }

    private static function slots(Pedido $p): array
    {
        $slots = $p->campo('slots', []);
        return is_array($slots) ? $slots : [];
    }

    private static function repetirAte(Pedido $p): ?string
    {
        $v = $p->campo('repetir_ate');
        return $v ? Pedido::data($v, 'data final da repetição') : null;
    }
}
