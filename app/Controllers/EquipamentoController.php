<?php
namespace App\Controllers;

use App\Http\Pedido;

class EquipamentoController extends CadastroController
{
    protected string $tabela = 'equipamento';
    protected string $rotulo = 'equipamento';

    protected function validar(Pedido $p): array
    {
        return ['nome' => $p->texto('nome', 80)];
    }
}
