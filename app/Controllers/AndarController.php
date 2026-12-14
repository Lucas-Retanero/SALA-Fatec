<?php
namespace App\Controllers;

use App\Database\Database;
use App\Http\Erro;
use App\Http\Pedido;

class AndarController extends CadastroController
{
    private const CORES = ['verde', 'azul', 'roxo', 'laranja', 'rosa', 'vermelho'];

    protected string $tabela = 'andar';
    protected string $ordem = 'ordem, nome';
    protected string $rotulo = 'andar';

    protected function validar(Pedido $p): array
    {
        $cor = strtolower($p->texto('cor', 10, false));
        $livre = preg_match('/^#[0-9a-f]{6}$/', $cor) === 1;
        if ($cor !== '' && !$livre && !in_array($cor, self::CORES, true)) {
            throw new Erro(422, 'Cor de andar desconhecida.');
        }
        // O nome do andar é escrito em branco sobre a cor, então ela precisa ser escura o bastante.
        if ($livre && self::contrasteComBranco($cor) < 4.5) {
            throw new Erro(422, 'Essa cor é muito clara para ler o texto em cima. Escolha um tom mais escuro.');
        }
        return ['nome' => $p->texto('nome', 50), 'ordem' => $p->inteiro('ordem', -10, 100, 0), 'cor' => $cor];
    }

    private static function contrasteComBranco(string $hex): float
    {
        $canal = function (int $inicio) use ($hex): float {
            $v = hexdec(substr($hex, $inicio, 2)) / 255;
            return $v <= 0.04045 ? $v / 12.92 : (($v + 0.055) / 1.055) ** 2.4;
        };
        return 1.05 / (0.2126 * $canal(1) + 0.7152 * $canal(3) + 0.0722 * $canal(5) + 0.05);
    }

    protected function remover(int $id): array
    {
        if (Database::valor('SELECT COUNT(*) FROM laboratorio WHERE id_andar = ?', [$id])) {
            throw new Erro(409, 'Este andar tem laboratórios. Mova-os antes de apagar.');
        }
        return parent::remover($id);
    }
}
