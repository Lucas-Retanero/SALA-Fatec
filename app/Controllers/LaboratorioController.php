<?php
namespace App\Controllers;

use App\Database\Database;
use App\Http\Erro;
use App\Http\Pedido;
use App\Services\Agenda;
use App\Services\Registro;

class LaboratorioController
{
    /** Laboratórios com andar, softwares e equipamentos. */
    public static function carregar(string $condicao = '1 = 1', array $params = []): array
    {
        $labs = Database::linhas(
            "SELECT l.*, a.nome AS andar FROM laboratorio l JOIN andar a ON a.id = l.id_andar
             WHERE $condicao ORDER BY a.ordem, a.nome, l.nome",
            $params
        );
        $softwares = Database::linhas(
            'SELECT ls.id_laboratorio, s.id, s.nome FROM laboratorio_software ls
             JOIN software s ON s.id = ls.id_software ORDER BY s.nome'
        );
        $equipamentos = Database::linhas(
            'SELECT le.id_laboratorio, e.id, e.nome, le.quantidade FROM laboratorio_equipamento le
             JOIN equipamento e ON e.id = le.id_equipamento ORDER BY e.nome'
        );
        $cursos = Database::linhas(
            'SELECT lc.id_laboratorio, c.id, c.nome FROM laboratorio_curso lc
             JOIN curso c ON c.id = lc.id_curso ORDER BY c.nome'
        );
        foreach ($labs as &$lab) {
            $doLab = fn (array $lista) => array_values(array_map(
                fn ($i) => array_diff_key($i, ['id_laboratorio' => 0]),
                array_filter($lista, fn ($i) => $i['id_laboratorio'] === $lab['id'])
            ));
            $lab['ativo'] = (bool) $lab['ativo'];
            $lab['lugares_estimados'] = (bool) $lab['lugares_estimados'];
            $lab['softwares'] = $doLab($softwares);
            $lab['equipamentos'] = $doLab($equipamentos);
            $lab['cursos'] = $doLab($cursos);
        }
        return $labs;
    }

    public function listar(): array
    {
        return self::carregar();
    }

    public function ver(Pedido $p, int $id): array
    {
        return self::carregar('l.id = ?', [$id])[0] ?? throw new Erro(404, 'Laboratório não encontrado.');
    }

    /** Segunda a sábado da semana que contém "inicio". */
    public function semana(Pedido $p, int $id): array
    {
        $base = new \DateTimeImmutable(Pedido::data($p->query('inicio', date('Y-m-d'))));
        $segunda = $base->modify('-' . ((int) $base->format('N') - 1) . ' days');
        $dias = array_map(fn ($i) => $segunda->modify("+$i days")->format('Y-m-d'), range(0, 5));
        $bloqueios = Database::linhas('SELECT * FROM bloqueio WHERE inicio <= ? AND fim >= ?', [$dias[5], $dias[0]]);
        $periodos = Database::linhas('SELECT id, codigo, inicio, fim, dias FROM periodo WHERE ativo = 1 ORDER BY inicio');

        $encerrados = [];
        $bloqueados = [];
        foreach ($dias as $dia) {
            foreach ($periodos as $per) {
                if (Agenda::encerrado($dia, $per['fim']) || !Agenda::valeNoDia($per, $dia)) {
                    $encerrados[] = "$dia|{$per['id']}";
                }
            }
            if ($motivo = Agenda::motivoBloqueio($dia, $bloqueios)) {
                $bloqueados[$dia] = $motivo;
            }
        }

        return [
            'laboratorio' => Agenda::marcarPermitidos([$this->ver($p, $id)], $p->usuario)[0],
            'hoje' => date('Y-m-d'),
            'dias' => $dias,
            'periodos' => $periodos,
            'encerrados' => $encerrados,
            'bloqueios' => (object) $bloqueados,
            'ocupacoes' => ReservaController::ocupacoes(
                'r.id_laboratorio = ? AND r.data BETWEEN ? AND ?',
                [$id, $dias[0], $dias[5]],
                $p->usuario
            ),
        ];
    }

    public function criar(Pedido $p): array
    {
        $dados = $this->dados($p, null);
        $id = Database::transacao(function () use ($p, $dados) {
            $id = Database::inserir('laboratorio', $dados);
            $this->vinculos($p, $id);
            return $id;
        });
        Registro::log($p->usuario['id'], 'criou', 'laboratório', $dados['nome']);
        return ['id' => $id, '_criado' => true];
    }

    public function editar(Pedido $p, int $id): array
    {
        $atual = Database::linha('SELECT * FROM laboratorio WHERE id = ?', [$id])
            ?? throw new Erro(404, 'Laboratório não encontrado.');
        $dados = $this->dados($p, $atual);

        // Desativar ou pôr em manutenção derruba as reservas futuras, com confirmação.
        $indisponivel = !$dados['ativo'] || $dados['manutencao'] !== '';
        $eraDisponivel = $atual['ativo'] && $atual['manutencao'] === '';
        if ($indisponivel && $eraDisponivel) {
            $afetadas = count(Agenda::futuras('r.id_laboratorio = ?', [$id]));
            if ($afetadas && !$p->campo('cancelar_reservas')) {
                throw new Erro(409, "Há $afetadas reserva(s) futura(s) neste laboratório.", ['afetadas' => $afetadas]);
            }
            $motivo = $dados['manutencao'] !== '' ? 'Manutenção: ' . $dados['manutencao'] : 'Laboratório desativado';
            Agenda::cancelarOndeFuturas('r.id_laboratorio = ?', [$id], mb_substr($motivo, 0, 200), $p->usuario);
        }

        Database::transacao(function () use ($p, $id, $dados) {
            Database::atualizar('laboratorio', $id, $dados);
            $this->vinculos($p, $id);
        });
        Registro::log($p->usuario['id'], 'editou', 'laboratório', $dados['nome']);
        return ['id' => $id];
    }

    public function apagar(Pedido $p, int $id): array
    {
        $lab = Database::linha('SELECT * FROM laboratorio WHERE id = ?', [$id])
            ?? throw new Erro(404, 'Laboratório não encontrado.');
        if (Database::valor('SELECT COUNT(*) FROM reserva WHERE id_laboratorio = ?', [$id])) {
            throw new Erro(409, 'Este laboratório tem histórico de reservas. Desative em vez de apagar.');
        }
        Database::executar('DELETE FROM laboratorio WHERE id = ?', [$id]);
        Registro::log($p->usuario['id'], 'apagou', 'laboratório', $lab['nome']);
        return ['ok' => true];
    }

    /** Guarda, troca ou remove (vazio) a foto da sala. A imagem fica no banco. */
    public function foto(Pedido $p, int $id): array
    {
        $this->ver($p, $id);
        $base64 = (string) $p->campo('imagem', '');
        $versao = 0;
        $dados = '';
        $tipo = '';
        if ($base64 !== '') {
            $dados = base64_decode($base64, true);
            $info = $dados === false ? false : @getimagesizefromstring($dados);
            if (!$info || !in_array($info['mime'], ['image/jpeg', 'image/png', 'image/webp'], true) || strlen($dados) > 800_000) {
                throw new Erro(422, 'Envie uma foto JPG, PNG ou WebP de até 800 KB.');
            }
            $tipo = $info['mime'];
            $versao = time();
        }
        Database::transacao(function () use ($id, $tipo, $base64, $versao) {
            Database::executar('DELETE FROM laboratorio_foto WHERE id_laboratorio = ?', [$id]);
            if ($versao) {
                Database::executar('INSERT INTO laboratorio_foto (id_laboratorio, tipo, dados) VALUES (?, ?, ?)', [$id, $tipo, $base64]);
            }
            Database::atualizar('laboratorio', $id, ['foto' => $versao]);
        });
        Registro::log($p->usuario['id'], 'editou', 'foto da sala', (string) $id);
        return ['foto' => $versao];
    }

    /** Campos enviados sobrescrevem; os ausentes mantêm o valor atual. */
    private function dados(Pedido $p, ?array $atual): array
    {
        $valor = fn (string $c, mixed $padrao) => $p->tem($c) ? $p->campo($c) : ($atual[$c] ?? $padrao);
        $completo = new Pedido([
            'nome' => $valor('nome', ''),
            'id_andar' => $valor('id_andar', 0),
            'capacidade' => $valor('capacidade', 0),
            'computadores' => $valor('computadores', 0),
            'descricao' => $valor('descricao', ''),
            'extras' => $valor('extras', ''),
            'manutencao' => $valor('manutencao', ''),
            'chave' => $valor('chave', ''),
            'tipo' => $valor('tipo', ''),
            'localizacao' => $valor('localizacao', ''),
            'responsavel' => $valor('responsavel', ''),
            'restricoes' => $valor('restricoes', ''),
            'planta' => $valor('planta', ''),
        ], []);

        $dados = [
            'nome' => $completo->texto('nome', 50),
            'id_andar' => $completo->inteiro('id_andar', 1, PHP_INT_MAX, rotulo: 'andar'),
            'capacidade' => $completo->inteiro('capacidade', 0, 500), // 0: não informada
            'computadores' => $completo->inteiro('computadores', 0, 500),
            'projecao' => $valor('projecao', 'nenhum'),
            'descricao' => $completo->texto('descricao', 400, false, 'descrição'),
            'manutencao' => $completo->texto('manutencao', 200, false, 'manutenção'),
            'ativo' => (int) (bool) $valor('ativo', 1),
            'chave' => $completo->texto('chave', 160, false, 'onde pegar a chave'),
            'extras' => $completo->texto('extras', 600, false, 'outras informações'),
            'tipo' => $completo->texto('tipo', 60, false, 'tipo de ambiente'),
            'localizacao' => $completo->texto('localizacao', 120, false, 'localização'),
            'responsavel' => $completo->texto('responsavel', 80, false, 'responsável'),
            'restricoes' => $completo->texto('restricoes', 300, false, 'restrições de uso'),
            'lousa' => (string) $valor('lousa', ''),
            'disposicao' => $valor('disposicao', 'fileiras'),
            'por_fileira' => (int) $valor('por_fileira', 8),
            'planta' => $completo->texto('planta', 400, false, 'desenho da sala'),
            'lugares_estimados' => (int) (bool) $valor('lugares_estimados', 0),
        ];
        if (!in_array($dados['disposicao'], ['fileiras', 'bancadas', 'u', 'ilhas'], true)) {
            throw new Erro(422, 'Disposição de sala desconhecida.');
        }
        $dados['por_fileira'] = max(2, min(14, $dados['por_fileira']));
        // Desenho lugar a lugar: fileiras separadas por "/", com c (computador), m (lugar) e . (vazio).
        if ($dados['planta'] !== '' && !preg_match('#^[cm.]{1,16}(/[cm.]{1,16}){0,19}$#', $dados['planta'])) {
            throw new Erro(422, 'Desenho da sala inválido.');
        }
        if (!in_array($dados['projecao'], ['nenhum', 'projetor', 'tv', 'ambos'], true)) {
            throw new Erro(422, 'Projeção inválida.');
        }
        if (!in_array($dados['lousa'], ['', 'branca', 'giz', 'digital', 'nenhuma'], true)) {
            throw new Erro(422, 'Tipo de lousa desconhecido.');
        }
        if (!Database::valor('SELECT id FROM andar WHERE id = ?', [$dados['id_andar']])) {
            throw new Erro(422, 'Andar não encontrado.');
        }
        if (Database::valor('SELECT id FROM laboratorio WHERE nome = ? AND id <> ?', [$dados['nome'], $atual['id'] ?? 0])) {
            throw new Erro(409, 'Já existe um laboratório com esse nome.');
        }
        return $dados;
    }

    private function vinculos(Pedido $p, int $id): void
    {
        if ($p->tem('softwares')) {
            Database::executar('DELETE FROM laboratorio_software WHERE id_laboratorio = ?', [$id]);
            foreach ($p->ids('softwares') as $s) {
                if (Database::valor('SELECT id FROM software WHERE id = ?', [$s])) {
                    Database::executar('INSERT INTO laboratorio_software (id_laboratorio, id_software) VALUES (?, ?)', [$id, $s]);
                }
            }
        }
        if ($p->tem('cursos')) {
            Database::executar('DELETE FROM laboratorio_curso WHERE id_laboratorio = ?', [$id]);
            foreach ($p->ids('cursos') as $c) {
                if (Database::valor('SELECT id FROM curso WHERE id = ?', [$c])) {
                    Database::executar('INSERT INTO laboratorio_curso (id_laboratorio, id_curso) VALUES (?, ?)', [$id, $c]);
                }
            }
        }
        if ($p->tem('equipamentos')) {
            Database::executar('DELETE FROM laboratorio_equipamento WHERE id_laboratorio = ?', [$id]);
            $vistos = [];
            foreach ((array) $p->campo('equipamentos') as $e) {
                $idEquip = (int) ($e['id'] ?? 0);
                if (!isset($vistos[$idEquip]) && Database::valor('SELECT id FROM equipamento WHERE id = ?', [$idEquip])) {
                    $vistos[$idEquip] = true;
                    $qtd = max(1, min(999, (int) ($e['quantidade'] ?? 1)));
                    Database::executar(
                        'INSERT INTO laboratorio_equipamento (id_laboratorio, id_equipamento, quantidade) VALUES (?, ?, ?)',
                        [$id, $idEquip, $qtd]
                    );
                }
            }
        }
    }
}
