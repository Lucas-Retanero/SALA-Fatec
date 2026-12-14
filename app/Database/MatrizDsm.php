<?php
namespace App\Database;

/**
 * Disciplinas com aula presencial do curso de DSM, por semestre, conforme o
 * Projeto Pedagógico do curso. As que são só a distância não usam sala.
 */
class MatrizDsm
{
    public const CURSO = 'Desenvolvimento de Software Multiplataforma';

    private const SEMESTRES = [
        1 => ['Algoritmo e Lógica de Programação', 'Desenvolvimento Web I', 'Design Digital', 'Engenharia de Software I',
            'Modelagem de Banco de Dados', 'Sistemas Operacionais e Redes de Computadores'],
        2 => ['Técnica de Programação I', 'Desenvolvimento Web II', 'Matemática para Computação', 'Engenharia de Software II',
            'Banco de Dados Relacional', 'Estrutura de Dados'],
        3 => ['Técnica de Programação II', 'Desenvolvimento Web III', 'Álgebra Linear', 'Gestão Ágil de Projetos de Software',
            'Banco de Dados Não Relacional', 'Interação Humano Computador', 'Inglês I'],
        4 => ['Integração e Entrega Contínua', 'Laboratório de Desenvolvimento Web', 'Internet das Coisas e Aplicações',
            'Programação para Dispositivos Móveis I', 'Estatística Aplicada', 'Experiência do Usuário', 'Inglês II'],
        5 => ['Computação em Nuvem I', 'Aprendizagem de Máquina', 'Laboratório de Desenvolvimento Móvel',
            'Programação para Dispositivos Móveis II', 'Segurança no Desenvolvimento de Aplicações'],
        6 => ['Laboratório de Desenvolvimento Multiplataforma'],
    ];

    /** Devolve quantas disciplinas foram criadas. */
    public static function carregar(): int
    {
        $curso = Database::valor('SELECT id FROM curso WHERE nome = ?', [self::CURSO])
            ?: Database::inserir('curso', ['nome' => self::CURSO]);
        $criadas = 0;
        foreach (self::SEMESTRES as $semestre => $nomes) {
            foreach ($nomes as $nome) {
                $id = Database::valor('SELECT id FROM disciplina WHERE id_curso = ? AND nome = ?', [$curso, $nome]);
                if ($id) {
                    Database::atualizar('disciplina', (int) $id, ['semestre' => $semestre, 'ativo' => 1]);
                } else {
                    Database::inserir('disciplina', ['id_curso' => $curso, 'nome' => $nome, 'semestre' => $semestre]);
                    $criadas++;
                }
            }
        }
        return $criadas;
    }
}
