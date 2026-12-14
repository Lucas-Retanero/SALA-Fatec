<?php
namespace App\Http;

use App\Rotas\Rotas;
use App\utils\Auth;

/**
 * Recebe a requisição, confere o acesso ANTES de chamar o controller
 * e devolve JSON.
 */
class Aplicacao
{
    public static function executar(): void
    {
        header('X-Content-Type-Options: nosniff');
        header('Referrer-Policy: same-origin');
        header('Cache-Control: no-store');
        try {
            [$status, $dados] = self::despachar();
            self::json($status, $dados);
        } catch (Erro $e) {
            self::json($e->status, ['erro' => $e->getMessage()] + $e->extra);
        } catch (\Throwable $e) {
            error_log((string) $e);
            self::json(500, ['erro' => 'Algo deu errado no servidor. Tente de novo.']);
        }
    }

    private static function despachar(): array
    {
        $metodo = $_SERVER['REQUEST_METHOD'];
        $caminho = preg_replace('#^.*?/api(?=/)#', '', parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
        $caminho = rtrim($caminho, '/');

        foreach (Rotas::lista() as [$m, $rota, $acesso, $acao]) {
            $padrao = '#^' . str_replace('{id}', '(\d{1,9})', $rota) . '$#';
            if ($m !== $metodo || !preg_match($padrao, $caminho, $partes)) {
                continue;
            }
            $corpo = json_decode(file_get_contents('php://input') ?: '[]', true);
            $pedido = new Pedido(is_array($corpo) ? $corpo : [], $_GET);
            if ($acesso !== 'publico') {
                $pedido->usuario = Auth::exigir($acesso, $caminho);
            }
            [$classe, $funcao] = $acao;
            $parametros = array_map('intval', array_slice($partes, 1));
            $resposta = (new $classe())->$funcao($pedido, ...$parametros);

            return [$metodo === 'POST' && ($resposta['_criado'] ?? false) ? 201 : 200, self::limpar($resposta)];
        }
        throw new Erro(404, 'Rota não encontrada.');
    }

    private static function limpar(mixed $dados): mixed
    {
        if (is_array($dados)) {
            unset($dados['_criado']);
        }
        return $dados;
    }

    private static function json(int $status, mixed $dados): void
    {
        if (is_array($dados) && isset($dados['_csv'])) {
            header('Content-Type: text/csv; charset=UTF-8');
            header('Content-Disposition: attachment; filename="reservas.csv"');
            echo $dados['_csv'];
            return;
        }
        if (is_array($dados) && isset($dados['_imagem'])) {
            header('Content-Type: ' . $dados['_tipo']);
            header('Cache-Control: public, max-age=86400');
            echo $dados['_imagem'];
            return;
        }
        http_response_code($status);
        header('Content-Type: application/json; charset=UTF-8');
        echo json_encode($dados, JSON_UNESCAPED_UNICODE);
    }
}
