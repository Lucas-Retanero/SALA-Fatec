<?php
namespace App\Database;

use PDO;
use PDOException;

class Instalador
{
    private const PERIODOS = [
        ['1M', '07:40', '09:20'], ['2M', '09:30', '11:10'], ['3M', '11:20', '13:00'],
        ['1T', '14:50', '16:30'], ['2T', '16:40', '18:20'],
        ['1N', '19:00', '20:40'], ['2N', '20:50', '22:30'],
    ];

    /**
     * Cria o banco e as tabelas. Pode rodar de novo: não apaga nada.
     * Devolve false se já existia algum usuário (o master não é recriado).
     */
    public static function instalar(string $email, string $senha, bool $trocarSenha = true): bool
    {
        $db = Database::config()['database'];
        if ($db['driver'] === 'mysql') {
            self::servidorMysql()->exec(
                "CREATE DATABASE IF NOT EXISTS `{$db['mysql']['db_name']}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            );
        }

        self::esquema();
        self::colunas();

        if (!Database::valor('SELECT COUNT(*) FROM periodo')) {
            foreach (self::PERIODOS as [$codigo, $inicio, $fim]) {
                Database::inserir('periodo', compact('codigo', 'inicio', 'fim'));
            }
        }

        if (Database::valor('SELECT COUNT(*) FROM usuario')) {
            return false;
        }
        Database::inserir('usuario', [
            'nome' => 'Coordenação',
            'email' => strtolower($email),
            'senha' => password_hash($senha, PASSWORD_DEFAULT),
            'perfil' => 'AdminMaster',
            'trocar_senha' => $trocarSenha,
            'criado_em' => date('Y-m-d H:i:s'),
        ]);
        return true;
    }

    /** Traz um banco que já existe para a versão atual, sem apagar nada. */
    public static function atualizar(): bool
    {
        try {
            Database::conexao()->query('SELECT 1 FROM andar LIMIT 1');
        } catch (PDOException) {
            return false; // ainda não há banco: a instalação normal cria tudo
        }
        self::esquema();
        self::colunas();
        if (Database::driver() === 'mysql') {
            Database::conexao()->exec('ALTER TABLE config MODIFY valor VARCHAR(300) NOT NULL');
        }
        return true;
    }

    private static function esquema(): void
    {
        $pk = Database::driver() === 'sqlite'
            ? 'INTEGER PRIMARY KEY AUTOINCREMENT'
            : 'INTEGER AUTO_INCREMENT PRIMARY KEY';
        $sql = preg_replace('/^--.*$/m', '', file_get_contents(__DIR__ . '/reserva.sql'));
        foreach (array_filter(array_map('trim', explode(';', str_replace('{{PK}}', $pk, $sql)))) as $comando) {
            Database::conexao()->exec($comando);
        }
    }

    /** Colunas criadas depois da primeira versão. */
    private static function colunas(): void
    {
        foreach ([
            ['andar', 'cor', "VARCHAR(10) NOT NULL DEFAULT ''"],
            ['laboratorio', 'disposicao', "VARCHAR(10) NOT NULL DEFAULT 'fileiras'"],
            ['laboratorio', 'por_fileira', 'INTEGER NOT NULL DEFAULT 8'],
            ['laboratorio', 'planta', "VARCHAR(400) NOT NULL DEFAULT ''"],
            ['laboratorio', 'lugares_estimados', 'INTEGER NOT NULL DEFAULT 0'],
            ['laboratorio', 'extras', "VARCHAR(600) NOT NULL DEFAULT ''"],
            ['laboratorio', 'foto', 'INTEGER NOT NULL DEFAULT 0'],
            ['periodo', 'dias', "VARCHAR(13) NOT NULL DEFAULT '1,2,3,4,5,6'"],
            ['laboratorio', 'chave', "VARCHAR(160) NOT NULL DEFAULT ''"],
            ['usuario', 'ultimo_acesso', "VARCHAR(19) NOT NULL DEFAULT ''"],
            ['usuario', 'ramal', "VARCHAR(20) NOT NULL DEFAULT ''"],
            ['disciplina', 'semestre', 'INTEGER NOT NULL DEFAULT 0'],
            ['laboratorio', 'lousa', "VARCHAR(10) NOT NULL DEFAULT ''"],
            ['laboratorio', 'tipo', "VARCHAR(60) NOT NULL DEFAULT ''"],
            ['laboratorio', 'localizacao', "VARCHAR(120) NOT NULL DEFAULT ''"],
            ['laboratorio', 'responsavel', "VARCHAR(80) NOT NULL DEFAULT ''"],
            ['laboratorio', 'restricoes', "VARCHAR(300) NOT NULL DEFAULT ''"],
        ] as [$tabela, $coluna, $tipo]) {
            try {
                Database::conexao()->query("SELECT $coluna FROM $tabela LIMIT 1");
            } catch (PDOException) {
                Database::conexao()->exec("ALTER TABLE $tabela ADD COLUMN $coluna $tipo");
            }
        }
    }

    public static function apagarBancoDeTeste(): void
    {
        Database::desconectar();
        self::servidorMysql()->exec('DROP DATABASE IF EXISTS fatec_sala_teste');
    }

    private static function servidorMysql(): PDO
    {
        $m = Database::config()['database']['mysql'];
        return new PDO("mysql:host={$m['host']};port={$m['port']}", $m['username'], $m['password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        ]);
    }
}
