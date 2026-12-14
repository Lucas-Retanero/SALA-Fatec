<?php
namespace App\Services;

use App\Database\Database;

/** Parâmetros que a coordenação pode mudar. */
class Regras
{
    private const PADRAO = [
        'aprovacao' => 'recorrentes',     // nunca | recorrentes | sempre
        'antecedencia_max_dias' => '180', // só para professores
        'antecedencia_min_horas' => '0',  // só para professores; 0 = até o fim do período
        'limite_ativas' => '0',           // 0 = sem limite
        'fim_semestre' => '',             // sugestão de término das séries
        'max_repeticoes' => '0',          // semanas numa reserva de professor; 0 = sem limite
        'aviso_login' => '',              // recado mostrado na tela de entrada
        'manutencao_sistema' => '',       // com texto, professores só consultam
    ];

    public static function todas(): array
    {
        $salvas = [];
        foreach (Database::linhas('SELECT chave, valor FROM config') as $l) {
            $salvas[$l['chave']] = $l['valor'];
        }
        $r = array_merge(self::PADRAO, array_intersect_key($salvas, self::PADRAO));
        $r['antecedencia_max_dias'] = (int) $r['antecedencia_max_dias'];
        $r['limite_ativas'] = (int) $r['limite_ativas'];
        $r['max_repeticoes'] = (int) $r['max_repeticoes'];
        $r['antecedencia_min_horas'] = (int) $r['antecedencia_min_horas'];
        // Havendo semestre cadastrado, as séries terminam junto com o atual (ou o próximo).
        $semestre = Database::valor('SELECT fim FROM semestre WHERE fim >= ? ORDER BY inicio', [date('Y-m-d')]);
        $r['fim_semestre'] = $semestre ?: $r['fim_semestre'];
        return $r;
    }

    public static function salvar(string $chave, string $valor): void
    {
        Database::transacao(function () use ($chave, $valor) {
            Database::executar('DELETE FROM config WHERE chave = ?', [$chave]);
            Database::executar('INSERT INTO config (chave, valor) VALUES (?, ?)', [$chave, $valor]);
        });
    }
}
