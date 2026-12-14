<?php
namespace App\Database;

/**
 * Traz as salas de um inventário em JSON (nome, andar, espelhamento, lousa, computadores,
 * responsável, observações e listas de equipamentos/programas separadas por ";").
 * Sala que já existe é deixada como está; nada é apagado.
 */
class ImportadorSalas
{
    /**
     * @param string $pasta de onde vêm as fotos citadas em "foto" (caminho relativo ao arquivo)
     * @return array{criadas: int, ignoradas: int, fotos: int}
     */
    public static function importar(array $salas, string $pasta = ''): array
    {
        return Database::transacao(function () use ($salas, $pasta) {
            $criadas = $ignoradas = $fotos = 0;
            foreach ($salas as $s) {
                $nome = self::cortar($s['nome'] ?? '', 50);
                if ($nome === '' || Database::valor('SELECT id FROM laboratorio WHERE LOWER(nome) = LOWER(?)', [$nome])) {
                    $ignoradas++;
                    $fotos += self::foto($pasta, $s, $nome);
                    continue;
                }
                $pc = trim((string) ($s['computadores'] ?? ''));
                $extras = $programas = [];
                if ($pc !== '' && !ctype_digit($pc)) {
                    $extras[] = "Computadores: $pc";
                }
                foreach (array_unique($s['equipamentos'] ?? []) as $texto) {
                    // Lista separada por ";" vira programas; frase solta fica como informação.
                    if (!str_contains($texto, ';')) {
                        $extras[] = "Equipamentos: $texto";
                        continue;
                    }
                    foreach (explode(';', $texto) as $item) {
                        $item = self::cortar(rtrim(trim($item), '.'), 80);
                        if ($item !== '') {
                            $programas[strtolower($item)] = $item;
                        }
                    }
                }
                $observacoes = trim((string) ($s['observacoes'] ?? ''));
                $chave = stripos($observacoes, 'chave') !== false;
                $projecao = $s['projecao'] ?? 'nenhum';
                $lousa = $s['lousa'] ?? '';

                $id = Database::inserir('laboratorio', [
                    'nome' => $nome,
                    'id_andar' => self::andar((string) $s['andar']),
                    // o sistema antigo não registra lugares; o inventário pode trazer uma estimativa
                    'capacidade' => min(500, (int) ($s['lugares'] ?? 0)),
                    'planta' => preg_match('#^[cm.]{1,16}(/[cm.]{1,16}){0,19}$#', $s['planta'] ?? '') ? $s['planta'] : '',
                    'lugares_estimados' => (int) !empty($s['estimado']),
                    'computadores' => min(500, (int) $pc),
                    'projecao' => in_array($projecao, ['nenhum', 'projetor', 'tv', 'ambos'], true) ? $projecao : 'nenhum',
                    'lousa' => in_array($lousa, ['', 'branca', 'giz', 'digital', 'nenhuma'], true) ? $lousa : '',
                    'responsavel' => self::cortar($s['responsavel'] ?? '', 80),
                    'chave' => $chave ? self::cortar($observacoes, 160) : '',
                    'extras' => self::cortar(implode("\n", !$chave && $observacoes !== '' ? [...$extras, $observacoes] : $extras), 600),
                ]);
                foreach ($programas as $programa) {
                    $idPrograma = Database::valor('SELECT id FROM software WHERE LOWER(nome) = LOWER(?)', [$programa])
                        ?? Database::inserir('software', ['nome' => $programa]);
                    Database::executar('INSERT INTO laboratorio_software (id_laboratorio, id_software) VALUES (?, ?)', [$id, $idPrograma]);
                }
                $criadas++;
                $fotos += self::foto($pasta, $s, $nome);
            }
            return ['criadas' => $criadas, 'ignoradas' => $ignoradas, 'fotos' => $fotos];
        });
    }

    /** Guarda a foto citada, se a sala ainda não tiver uma. */
    private static function foto(string $pasta, array $s, string $nome): int
    {
        $arquivo = (string) ($s['foto'] ?? '');
        $id = $nome === '' ? null : Database::valor('SELECT id FROM laboratorio WHERE LOWER(nome) = LOWER(?) AND foto = 0', [$nome]);
        if (!$id || $pasta === '' || $arquivo === '' || str_contains($arquivo, '..') || !is_file("$pasta/$arquivo")) {
            return 0;
        }
        $dados = file_get_contents("$pasta/$arquivo");
        $info = @getimagesizefromstring($dados);
        if (!$info || !in_array($info['mime'], ['image/jpeg', 'image/png', 'image/webp'], true) || strlen($dados) > 800_000) {
            return 0;
        }
        Database::executar('INSERT INTO laboratorio_foto (id_laboratorio, tipo, dados) VALUES (?, ?, ?)', [$id, $info['mime'], base64_encode($dados)]);
        Database::atualizar('laboratorio', (int) $id, ['foto' => time()]);
        return 1;
    }

    private static function andar(string $nome): int
    {
        $achado = Database::valor('SELECT id FROM andar WHERE LOWER(nome) = LOWER(?)', [$nome]);
        if ($achado) {
            return (int) $achado;
        }
        $ordem = preg_match('/^(\d)/', $nome, $m) ? (int) $m[1] + 1 : (str_starts_with($nome, 'Sub') ? 0 : 1);
        return Database::inserir('andar', ['nome' => self::cortar($nome, 40), 'ordem' => $ordem]);
    }

    private static function cortar(string $texto, int $max): string
    {
        preg_match('/^.{0,' . $max . '}/su', trim($texto), $m);
        return $m[0] ?? '';
    }
}
