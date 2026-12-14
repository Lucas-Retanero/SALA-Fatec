<?php
namespace App\Http;

/** Leitura e validação dos dados da requisição. */
class Pedido
{
    public array $usuario = [];

    public function __construct(private array $corpo, private array $query)
    {
    }

    public function tem(string $campo): bool
    {
        return array_key_exists($campo, $this->corpo);
    }

    public function campo(string $campo, mixed $padrao = null): mixed
    {
        return $this->corpo[$campo] ?? $padrao;
    }

    public function query(string $campo, string $padrao = ''): string
    {
        $v = $this->query[$campo] ?? $padrao;
        return is_string($v) ? $v : $padrao;
    }

    public function texto(string $campo, int $max, bool $obrigatorio = true, string $rotulo = ''): string
    {
        $v = $this->corpo[$campo] ?? '';
        $rotulo = $rotulo ?: $campo;
        if (!is_scalar($v)) {
            throw new Erro(422, "Valor inválido em $rotulo.");
        }
        $v = trim((string) $v);
        if ($obrigatorio && $v === '') {
            throw new Erro(422, "Preencha o campo $rotulo.");
        }
        if (mb_strlen($v) > $max) {
            throw new Erro(422, "O campo $rotulo aceita até $max caracteres.");
        }
        return $v;
    }

    public function inteiro(string $campo, int $min, int $max, ?int $padrao = null, string $rotulo = ''): int
    {
        $v = $this->corpo[$campo] ?? $padrao;
        $n = filter_var($v, FILTER_VALIDATE_INT, ['options' => ['min_range' => $min, 'max_range' => $max]]);
        if ($n === false) {
            throw new Erro(422, sprintf('%s precisa ser um número de %d a %d.', ucfirst($rotulo ?: $campo), $min, $max));
        }
        return $n;
    }

    public function email(string $campo = 'email'): string
    {
        $v = strtolower($this->texto($campo, 120, rotulo: 'e-mail'));
        if (!filter_var($v, FILTER_VALIDATE_EMAIL)) {
            throw new Erro(422, 'Informe um e-mail válido.');
        }
        return $v;
    }

    public static function data(mixed $v, string $rotulo = 'data'): string
    {
        $d = is_string($v) ? \DateTimeImmutable::createFromFormat('!Y-m-d', $v) : false;
        if (!$d || $d->format('Y-m-d') !== $v) {
            throw new Erro(422, "Informe uma $rotulo válida.");
        }
        return $v;
    }

    /** @return int[] */
    public function ids(string $campo, int $max = 500): array
    {
        $v = $this->corpo[$campo] ?? [];
        if (!is_array($v) || count($v) > $max) {
            throw new Erro(422, "Lista inválida em $campo.");
        }
        return array_values(array_unique(array_filter(array_map('intval', array_filter($v, 'is_scalar')), fn ($i) => $i > 0)));
    }
}
