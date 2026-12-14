<?php
namespace App\Database;

use PDO;

/** Conexão única com o banco e atalhos para consultas preparadas. */
class Database
{
    private static ?PDO $pdo = null;

    public static function config(): array
    {
        return require __DIR__ . '/config.php';
    }

    public static function driver(): string
    {
        return self::config()['database']['driver'];
    }

    public static function conexao(): PDO
    {
        if (self::$pdo) {
            return self::$pdo;
        }
        $db = self::config()['database'];
        $opcoes = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ];
        if ($db['driver'] === 'sqlite') {
            self::$pdo = new PDO('sqlite:' . $db['sqlite']['path'], options: $opcoes);
            self::$pdo->exec('PRAGMA foreign_keys = ON');
            self::$pdo->exec('PRAGMA busy_timeout = 4000');
        } else {
            $m = $db['mysql'];
            $dsn = "mysql:host={$m['host']};port={$m['port']};dbname={$m['db_name']};charset=utf8mb4";
            self::$pdo = new PDO($dsn, $m['username'], $m['password'], $opcoes);
        }
        return self::$pdo;
    }

    public static function desconectar(): void
    {
        self::$pdo = null;
    }

    public static function executar(string $sql, array $params = []): int
    {
        return self::preparar($sql, $params)->rowCount();
    }

    public static function linhas(string $sql, array $params = []): array
    {
        return self::preparar($sql, $params)->fetchAll();
    }

    public static function linha(string $sql, array $params = []): ?array
    {
        return self::preparar($sql, $params)->fetch() ?: null;
    }

    public static function valor(string $sql, array $params = []): mixed
    {
        $v = self::preparar($sql, $params)->fetchColumn();
        return $v === false ? null : $v;
    }

    /** Os nomes de tabela e coluna vêm sempre do código, nunca da requisição. */
    public static function inserir(string $tabela, array $dados): int
    {
        $colunas = implode(', ', array_keys($dados));
        $marcas = implode(', ', array_fill(0, count($dados), '?'));
        self::preparar("INSERT INTO $tabela ($colunas) VALUES ($marcas)", array_values($dados));
        return (int) self::conexao()->lastInsertId();
    }

    public static function atualizar(string $tabela, int $id, array $dados): void
    {
        if (!$dados) {
            return;
        }
        $sets = implode(', ', array_map(fn ($c) => "$c = ?", array_keys($dados)));
        self::preparar("UPDATE $tabela SET $sets WHERE id = ?", [...array_values($dados), $id]);
    }

    public static function transacao(callable $funcao): mixed
    {
        $pdo = self::conexao();
        if ($pdo->inTransaction()) {
            return $funcao();
        }
        $pdo->beginTransaction();
        try {
            $resultado = $funcao();
            $pdo->commit();
            return $resultado;
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    /** "?, ?, ?" para cláusulas IN. */
    public static function marcas(array $valores): string
    {
        return implode(', ', array_fill(0, count($valores), '?'));
    }

    private static function preparar(string $sql, array $params): \PDOStatement
    {
        $stmt = self::conexao()->prepare($sql);
        foreach (array_values($params) as $i => $valor) {
            $tipo = match (true) {
                is_int($valor) => PDO::PARAM_INT,
                is_bool($valor) => PDO::PARAM_INT,
                $valor === null => PDO::PARAM_NULL,
                default => PDO::PARAM_STR,
            };
            $stmt->bindValue($i + 1, is_bool($valor) ? (int) $valor : $valor, $tipo);
        }
        $stmt->execute();
        return $stmt;
    }
}
