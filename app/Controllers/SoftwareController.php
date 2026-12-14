<?php
namespace App\Controllers;

use App\Http\Pedido;

class SoftwareController extends CadastroController
{
    protected string $tabela = 'software';
    protected string $rotulo = 'software';

    protected function validar(Pedido $p): array
    {
        return ['nome' => $p->texto('nome', 80)];
    }
}
