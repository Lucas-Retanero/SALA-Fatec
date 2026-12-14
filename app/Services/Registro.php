<?php
namespace App\Services;

use App\Database\Database;

/** Log de ações e avisos para os usuários. */
class Registro
{
    public static function log(?int $idUsuario, string $acao, string $alvo, string $detalhe = ''): void
    {
        Database::inserir('log', [
            'id_usuario' => $idUsuario,
            'acao' => $acao,
            'alvo' => $alvo,
            'detalhe' => mb_substr($detalhe, 0, 200),
            'criado_em' => date('Y-m-d H:i:s'),
        ]);
    }

    public static function avisar(int $idUsuario, string $texto, string $link = ''): void
    {
        Database::inserir('notificacao', [
            'id_usuario' => $idUsuario,
            'texto' => mb_substr($texto, 0, 300),
            'link' => $link,
            'criado_em' => date('Y-m-d H:i:s'),
        ]);
    }

    public static function avisarAdmins(string $texto, string $link = ''): void
    {
        foreach (Database::linhas("SELECT id FROM usuario WHERE ativo = 1 AND perfil IN ('Admin', 'AdminMaster')") as $admin) {
            self::avisar($admin['id'], $texto, $link);
        }
    }
}
