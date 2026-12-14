<?php
namespace App\Http;

/** Erro esperado: vira uma resposta JSON com o status dado. */
class Erro extends \Exception
{
    public function __construct(public int $status, string $mensagem, public array $extra = [])
    {
        parent::__construct($mensagem);
    }
}
