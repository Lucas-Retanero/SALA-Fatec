<?php
namespace App\Controllers;

use App\Database\Database;
use App\Http\Erro;
use App\Http\Pedido;
use App\Services\Registro;

class DisciplinaController extends CadastroController
{
    protected string $tabela = 'disciplina';
    protected string $rotulo = 'disciplina';
    protected ?string $unico = null;

    public function listar(): array
    {
        return Database::linhas(
            'SELECT d.*, c.nome AS curso FROM disciplina d JOIN curso c ON c.id = d.id_curso
             WHERE d.ativo = 1 ORDER BY c.nome, d.nome'
        );
    }

    protected function validar(Pedido $p): array
    {
        $dados = ['nome' => $p->texto('nome', 80), 'id_curso' => $p->inteiro('id_curso', 1, PHP_INT_MAX, rotulo: 'curso')];
        // Semestre do curso (0 = não informado): vira a turma sugerida na reserva.
        $semestre = (int) $p->campo('semestre', 0);
        if ($semestre < 0 || $semestre > 12) {
            throw new Erro(422, 'O semestre vai de 1 a 12.');
        }
        $dados['semestre'] = $semestre;
        if (!Database::valor('SELECT id FROM curso WHERE id = ?', [$dados['id_curso']])) {
            throw new Erro(422, 'Curso não encontrado.');
        }
        return $dados;
    }

    /** Cadastra o que falta da matriz do DSM. Rodar de novo não duplica nada. */
    public function matrizDsm(Pedido $p): array
    {
        $total = Database::transacao(fn () => \App\Database\MatrizDsm::carregar());
        Registro::log($p->usuario['id'], 'importou', 'matriz do DSM', "$total disciplina(s)");
        return ['total' => $total];
    }

    /** Disciplina já usada em reserva só é escondida, para manter o histórico. */
    protected function remover(int $id): array
    {
        if (Database::valor('SELECT COUNT(*) FROM reserva WHERE id_disciplina = ?', [$id])) {
            Database::atualizar('disciplina', $id, ['ativo' => 0]);
            return ['ok' => true, 'desativado' => true];
        }
        return parent::remover($id);
    }
}
