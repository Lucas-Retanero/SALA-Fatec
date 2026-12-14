<?php
namespace App\Controllers;

use App\Database\Database;
use App\Http\Erro;
use App\Http\Pedido;

class CursoController extends CadastroController
{
    protected string $tabela = 'curso';
    protected string $rotulo = 'curso';

    protected function validar(Pedido $p): array
    {
        return ['nome' => $p->texto('nome', 80)];
    }

    protected function remover(int $id): array
    {
        if (Database::valor('SELECT COUNT(*) FROM disciplina WHERE id_curso = ?', [$id])) {
            throw new Erro(409, 'Este curso tem disciplinas. Apague-as antes.');
        }
        return parent::remover($id);
    }
}
