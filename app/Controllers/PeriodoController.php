<?php
namespace App\Controllers;

use App\Database\Database;
use App\Http\Erro;
use App\Http\Pedido;
use App\Services\Agenda;

class PeriodoController extends CadastroController
{
    protected string $tabela = 'periodo';
    protected string $ordem = 'inicio';
    protected string $rotulo = 'período';
    protected ?string $unico = 'codigo';

    protected function validar(Pedido $p): array
    {
        $dados = [
            'codigo' => $p->texto('codigo', 8, rotulo: 'código'),
            'inicio' => $p->texto('inicio', 5, rotulo: 'início'),
            'fim' => $p->texto('fim', 5),
        ];
        $hora = '/^([01]\d|2[0-3]):[0-5]\d$/';
        if (!preg_match($hora, $dados['inicio']) || !preg_match($hora, $dados['fim']) || $dados['inicio'] >= $dados['fim']) {
            throw new Erro(422, 'Informe um horário de início e um de fim válidos.');
        }
        $dados['ativo'] = (int) (bool) $p->campo('ativo', 1);
        $dias = $p->campo('dias') ?: '1,2,3,4,5,6';
        $dias = array_intersect(['1', '2', '3', '4', '5', '6'], array_map('trim', explode(',', is_string($dias) ? $dias : '')));
        if (!$dias) {
            throw new Erro(422, 'Marque pelo menos um dia da semana.');
        }
        $dados['dias'] = implode(',', $dias);
        return $dados;
    }

    protected function antesDeSalvar(Pedido $p, array $dados, int $id = 0): void
    {
        foreach ($id ? Agenda::futuras('r.id_periodo = ?', [$id]) : [] as $r) {
            if (!Agenda::valeNoDia($dados, $r['data'])) {
                throw new Erro(409, 'Há reservas futuras em um dia que você desmarcou. Cancele-as antes.');
            }
        }
    }

    protected function remover(int $id): array
    {
        if (Database::valor('SELECT COUNT(*) FROM reserva WHERE id_periodo = ?', [$id])) {
            Database::atualizar('periodo', $id, ['ativo' => 0]);
            return ['ok' => true, 'desativado' => true];
        }
        return parent::remover($id);
    }
}
