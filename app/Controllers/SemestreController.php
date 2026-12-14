<?php
namespace App\Controllers;

use App\Database\Database;
use App\Http\Erro;
use App\Http\Pedido;

/** Semestres letivos. Havendo algum cadastrado, professor só reserva dentro deles. */
class SemestreController extends CadastroController
{
    protected string $tabela = 'semestre';
    protected string $ordem = 'inicio';
    protected string $rotulo = 'semestre';

    protected function validar(Pedido $p): array
    {
        $dados = [
            'nome' => $p->texto('nome', 40),
            'inicio' => Pedido::data($p->campo('inicio'), 'data inicial'),
            'fim' => Pedido::data($p->campo('fim'), 'data final'),
        ];
        if ($dados['fim'] <= $dados['inicio']) {
            throw new Erro(422, 'A data final precisa vir depois da inicial.');
        }
        return $dados;
    }

    protected function antesDeSalvar(Pedido $p, array $dados, int $id = 0): void
    {
        if (Database::valor('SELECT id FROM semestre WHERE inicio <= ? AND fim >= ? AND id <> ?', [$dados['fim'], $dados['inicio'], $id])) {
            throw new Erro(409, 'As datas se cruzam com outro semestre.');
        }
    }
}
