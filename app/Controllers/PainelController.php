<?php
namespace App\Controllers;

use App\Database\Database;
use App\Http\Erro;
use App\Http\Pedido;
use App\Services\Registro;
use App\Services\Regras;
use App\utils\Auth;

/** Avisos, regras, log e relatórios. */
class PainelController
{
    public function notificacoes(Pedido $p): array
    {
        $id = $p->usuario['id'];
        $pendentes = Auth::ehAdmin($p->usuario)
            ? (int) Database::valor("SELECT COUNT(DISTINCT serie) FROM reserva WHERE status = 'pendente'")
              + (int) Database::valor("SELECT COUNT(*) FROM solicitacao WHERE status = 'pendente'")
            : 0;
        return [
            'nao_lidas' => (int) Database::valor('SELECT COUNT(*) FROM notificacao WHERE id_usuario = ? AND lida = 0', [$id]),
            'pendentes' => $pendentes,
            'itens' => Database::linhas('SELECT * FROM notificacao WHERE id_usuario = ? ORDER BY id DESC LIMIT 30', [$id]),
        ];
    }

    public function marcarLidas(Pedido $p): array
    {
        Database::executar('UPDATE notificacao SET lida = 1 WHERE id_usuario = ?', [$p->usuario['id']]);
        return ['ok' => true];
    }

    public function config(): array
    {
        return Regras::todas();
    }

    public function salvarConfig(Pedido $p): array
    {
        $novas = [];
        if ($p->tem('aprovacao')) {
            if (!in_array($p->campo('aprovacao'), ['nunca', 'recorrentes', 'sempre'], true)) {
                throw new Erro(422, 'Opção de aprovação inválida.');
            }
            $novas['aprovacao'] = $p->campo('aprovacao');
        }
        if ($p->tem('antecedencia_max_dias')) {
            $novas['antecedencia_max_dias'] = (string) $p->inteiro('antecedencia_max_dias', 1, 400, rotulo: 'antecedência');
        }
        if ($p->tem('antecedencia_min_horas')) {
            $novas['antecedencia_min_horas'] = (string) $p->inteiro('antecedencia_min_horas', 0, 336, rotulo: 'antecedência mínima');
        }
        if ($p->tem('limite_ativas')) {
            $novas['limite_ativas'] = (string) $p->inteiro('limite_ativas', 0, 500, rotulo: 'limite');
        }
        if ($p->tem('max_repeticoes')) {
            $novas['max_repeticoes'] = (string) $p->inteiro('max_repeticoes', 0, 60, rotulo: 'máximo de semanas');
        }
        foreach (['aviso_login' => 'aviso', 'manutencao_sistema' => 'aviso de manutenção'] as $campo => $rotulo) {
            if ($p->tem($campo)) {
                $novas[$campo] = $p->texto($campo, 300, false, $rotulo);
            }
        }
        if ($p->tem('fim_semestre')) {
            $novas['fim_semestre'] = $p->campo('fim_semestre') ? Pedido::data($p->campo('fim_semestre')) : '';
        }
        foreach ($novas as $chave => $valor) {
            Regras::salvar($chave, $valor);
        }
        Registro::log($p->usuario['id'], 'editou', 'regras', implode(', ', array_keys($novas)));
        return Regras::todas();
    }

    public function logs(): array
    {
        return Database::linhas(
            'SELECT g.*, u.nome AS usuario FROM log g LEFT JOIN usuario u ON u.id = g.id_usuario
             ORDER BY g.id DESC LIMIT 200'
        );
    }

    public function uso(Pedido $p): array
    {
        [$de, $ate] = $this->intervalo($p);
        $filtro = "r.status = 'aprovada' AND r.data BETWEEN ? AND ?";
        $agrupar = fn (string $nome, string $juncao, string $grupo) => Database::linhas(
            "SELECT $nome AS nome, COUNT(*) AS total FROM reserva r $juncao WHERE $filtro
             GROUP BY $grupo ORDER BY total DESC, nome",
            [$de, $ate]
        );

        // Vagas: para cada dia letivo, os períodos daquele dia vezes as salas ativas.
        $dias = 0;
        $bloqueios = Database::linhas('SELECT * FROM bloqueio');
        for ($d = new \DateTime($de); $d->format('Y-m-d') <= $ate; $d->modify('+1 day')) {
            $data = $d->format('Y-m-d');
            if ($d->format('N') !== '7' && \App\Services\Agenda::motivoBloqueio($data, $bloqueios) === null) {
                $dias += count(\App\Services\Agenda::periodosDoDia($data));
            }
        }
        $vagas = $dias * (int) Database::valor('SELECT COUNT(*) FROM laboratorio WHERE ativo = 1');

        return [
            'de' => $de,
            'ate' => $ate,
            'total' => (int) Database::valor("SELECT COUNT(*) FROM reserva r WHERE $filtro", [$de, $ate]),
            'vagas' => $vagas,
            'por_laboratorio' => $agrupar('l.nome', 'JOIN laboratorio l ON l.id = r.id_laboratorio', 'l.id, l.nome'),
            'por_periodo' => Database::linhas(
                "SELECT p.codigo AS nome, COUNT(r.id) AS total FROM periodo p
                 LEFT JOIN reserva r ON r.id_periodo = p.id AND $filtro
                 WHERE p.ativo = 1 GROUP BY p.id, p.codigo, p.inicio ORDER BY p.inicio",
                [$de, $ate]
            ),
            'por_professor' => $agrupar('u.nome', 'JOIN usuario u ON u.id = r.id_usuario', 'u.id, u.nome'),
        ];
    }

    public function csv(Pedido $p): array
    {
        [$de, $ate] = $this->intervalo($p);
        $linhas = Database::linhas(
            'SELECT r.data, p.codigo, p.inicio, p.fim, l.nome AS laboratorio, u.nome AS professor,
                    d.nome AS disciplina, r.observacao, r.status
             FROM reserva r
             JOIN periodo p ON p.id = r.id_periodo
             JOIN laboratorio l ON l.id = r.id_laboratorio
             JOIN usuario u ON u.id = r.id_usuario
             LEFT JOIN disciplina d ON d.id = r.id_disciplina
             WHERE r.data BETWEEN ? AND ? ORDER BY r.data, p.inicio, l.nome',
            [$de, $ate]
        );
        $saida = fopen('php://temp', 'r+');
        fwrite($saida, "\xEF\xBB\xBF"); // para o Excel reconhecer os acentos
        fputcsv($saida, ['Data', 'Período', 'Início', 'Fim', 'Laboratório', 'Professor', 'Disciplina', 'Observação', 'Situação'], ';', '"', '');
        foreach ($linhas as $l) {
            // Texto começando com = + - @ viraria fórmula na planilha.
            $l = array_map(fn ($v) => preg_match('/^[=+\-@\t\r]/', (string) $v) ? "'$v" : $v, $l);
            fputcsv($saida, $l, ';', '"', '');
        }
        rewind($saida);
        return ['_csv' => stream_get_contents($saida)];
    }

    /** Padrão: os últimos 30 e os próximos 30 dias. */
    private function intervalo(Pedido $p): array
    {
        $de = Pedido::data($p->query('de') ?: date('Y-m-d', strtotime('-30 days')), 'data inicial');
        $ate = Pedido::data($p->query('ate') ?: date('Y-m-d', strtotime('+30 days')), 'data final');
        if ($ate < $de || (strtotime($ate) - strtotime($de)) > 400 * 86400) {
            throw new Erro(422, 'Escolha um intervalo de até um ano.');
        }
        return [$de, $ate];
    }
}
