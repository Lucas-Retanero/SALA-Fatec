<?php
namespace App\Controllers;

use App\Http\Erro;
use App\Http\Pedido;
use App\Services\Agenda;

/** Feriados, recessos e outros dias sem reserva. */
class BloqueioController extends CadastroController
{
    protected string $tabela = 'bloqueio';
    protected string $ordem = 'inicio';
    protected string $rotulo = 'bloqueio';
    protected ?string $unico = null;

    protected function validar(Pedido $p): array
    {
        $dados = [
            'motivo' => $p->texto('motivo', 100),
            'inicio' => Pedido::data($p->campo('inicio'), 'data inicial'),
            'fim' => Pedido::data($p->campo('fim') ?: $p->campo('inicio'), 'data final'),
        ];
        if ($dados['fim'] < $dados['inicio']) {
            throw new Erro(422, 'A data final vem antes da inicial.');
        }
        return $dados;
    }

    protected function antesDeSalvar(Pedido $p, array $dados, int $id = 0): void
    {
        $intervalo = [$dados['inicio'], $dados['fim']];
        $afetadas = count(Agenda::futuras('r.data BETWEEN ? AND ?', $intervalo));
        if ($afetadas && !$p->campo('cancelar_reservas')) {
            throw new Erro(409, "Há $afetadas reserva(s) nesse intervalo.", ['afetadas' => $afetadas]);
        }
        Agenda::cancelarOndeFuturas('r.data BETWEEN ? AND ?', $intervalo, $dados['motivo'], $p->usuario);
    }
}
