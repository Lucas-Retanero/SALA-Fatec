<?php
namespace App\Rotas;

use App\Controllers\AuthController;
use App\Controllers\CadastroController;
use App\Controllers\LaboratorioController;
use App\Controllers\PainelController;
use App\Controllers\PublicoController;
use App\Controllers\ReservaController;
use App\Controllers\UsuarioController;

class Rotas
{
    /** [método, caminho, acesso (publico|logado|admin|master), [controller, função]] */
    public static function lista(): array
    {
        $rotas = [
            ['POST', '/login', 'publico', [AuthController::class, 'login']],
            ['GET', '/acesso', 'publico', [PublicoController::class, 'opcoesAcesso']],
            ['POST', '/senha/esqueci', 'publico', [PublicoController::class, 'esqueciSenha']],
            ['POST', '/senha/definir', 'publico', [PublicoController::class, 'definirSenha']],
            ['GET', '/me', 'logado', [AuthController::class, 'eu']],
            ['PUT', '/me', 'logado', [AuthController::class, 'atualizarDados']],
            ['PUT', '/me/senha', 'logado', [AuthController::class, 'trocarSenha']],
            ['POST', '/solicitacoes', 'publico', [PublicoController::class, 'pedirAcesso']],
            ['GET', '/fotos/{id}', 'publico', [PublicoController::class, 'foto']],
            ['GET', '/publico/aulas', 'publico', [PublicoController::class, 'aulas']],

            ['GET', '/grade', 'logado', [ReservaController::class, 'grade']],
            ['GET', '/reservas', 'logado', [ReservaController::class, 'listar']],
            ['GET', '/reservas/resumo', 'logado', [ReservaController::class, 'resumo']],
            ['POST', '/reservas', 'logado', [ReservaController::class, 'criar']],
            ['POST', '/reservas/previa', 'logado', [ReservaController::class, 'previa']],
            ['POST', '/reservas/cancelar', 'logado', [ReservaController::class, 'cancelar']],
            ['PUT', '/reservas/{id}', 'logado', [ReservaController::class, 'editar']],
            ['POST', '/reservas/decidir', 'admin', [ReservaController::class, 'decidir']],

            ['POST', '/disciplinas/matriz-dsm', 'admin', [\App\Controllers\DisciplinaController::class, 'matrizDsm']],

            ['GET', '/laboratorios', 'logado', [LaboratorioController::class, 'listar']],
            ['GET', '/laboratorios/{id}', 'logado', [LaboratorioController::class, 'ver']],
            ['GET', '/laboratorios/{id}/semana', 'logado', [LaboratorioController::class, 'semana']],
            ['POST', '/laboratorios', 'admin', [LaboratorioController::class, 'criar']],
            ['PUT', '/laboratorios/{id}', 'admin', [LaboratorioController::class, 'editar']],
            ['PUT', '/laboratorios/{id}/foto', 'admin', [LaboratorioController::class, 'foto']],
            ['DELETE', '/laboratorios/{id}', 'admin', [LaboratorioController::class, 'apagar']],

            ['GET', '/usuarios', 'admin', [UsuarioController::class, 'listar']],
            ['POST', '/usuarios', 'admin', [UsuarioController::class, 'criar']],
            ['POST', '/usuarios/importar', 'admin', [UsuarioController::class, 'importar']],
            ['PUT', '/usuarios/{id}', 'admin', [UsuarioController::class, 'editar']],
            ['PUT', '/usuarios/{id}/ativo', 'admin', [UsuarioController::class, 'ativar']],
            ['POST', '/usuarios/{id}/redefinir-senha', 'admin', [UsuarioController::class, 'redefinirSenha']],
            ['DELETE', '/usuarios/{id}', 'master', [UsuarioController::class, 'apagar']],
            ['GET', '/solicitacoes', 'admin', [UsuarioController::class, 'solicitacoes']],
            ['POST', '/solicitacoes/{id}/aprovar', 'admin', [UsuarioController::class, 'aprovarSolicitacao']],
            ['POST', '/solicitacoes/{id}/recusar', 'admin', [UsuarioController::class, 'recusarSolicitacao']],

            ['GET', '/notificacoes', 'logado', [PainelController::class, 'notificacoes']],
            ['POST', '/notificacoes/lidas', 'logado', [PainelController::class, 'marcarLidas']],
            ['GET', '/config', 'logado', [PainelController::class, 'config']],
            ['PUT', '/config', 'admin', [PainelController::class, 'salvarConfig']],
            ['GET', '/logs', 'admin', [PainelController::class, 'logs']],
            ['GET', '/relatorios/uso', 'admin', [PainelController::class, 'uso']],
            ['GET', '/relatorios/reservas.csv', 'admin', [PainelController::class, 'csv']],
        ];

        // Cadastros simples compartilham o mesmo controller.
        foreach (CadastroController::RECURSOS as $nome => $classe) {
            $rotas[] = ['GET', "/$nome", 'logado', [$classe, 'listar']];
            $rotas[] = ['POST', "/$nome", 'admin', [$classe, 'criar']];
            $rotas[] = ['PUT', "/$nome/{id}", 'admin', [$classe, 'editar']];
            $rotas[] = ['DELETE', "/$nome/{id}", 'admin', [$classe, 'apagar']];
        }
        return $rotas;
    }
}
