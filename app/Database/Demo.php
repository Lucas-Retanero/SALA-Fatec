<?php
namespace App\Database;

/**
 * Dados FICTÍCIOS para experimentar o sistema e apresentar o projeto.
 * Não use num ambiente real: as senhas abaixo são públicas.
 */
class Demo
{
    private const SENHA = 'Demo-1234';

    private const USUARIOS = [
        ['coordenacao@demo.test', 'Coordenação Demo', 'AdminMaster'],
        ['ana@demo.test', 'Ana Ribeiro', 'Professor'],
        ['bruno@demo.test', 'Bruno Takeda', 'Professor'],
        ['carla@demo.test', 'Carla Nogueira', 'Professor'],
        ['diego@demo.test', 'Diego Sampaio', 'Professor'],
        ['marcos@demo.test', 'Marcos Lima', 'Admin'],
    ];

    public static function instalar(): void
    {
        $criou = Instalador::instalar(self::USUARIOS[0][0], self::SENHA, trocarSenha: false);
        if (!$criou) {
            echo "O banco já tem usuários: os dados de demonstração não foram inseridos.\n";
            return;
        }
        Database::transacao(fn () => self::popular());
        echo 'Banco de demonstração pronto (' . Database::driver() . ").\n";
        echo "Contas (senha em app/Database/Demo.php):\n";
        foreach (self::USUARIOS as [$email, , $perfil]) {
            echo "  $email  ($perfil)\n";
        }
    }

    private static function popular(): void
    {
        $agora = date('Y-m-d H:i:s');
        Database::executar('UPDATE usuario SET nome = ? WHERE email = ?', [self::USUARIOS[0][1], self::USUARIOS[0][0]]);
        $usuarios = [1];
        foreach (array_slice(self::USUARIOS, 1) as [$email, $nome, $perfil]) {
            $usuarios[] = Database::inserir('usuario', [
                'nome' => $nome, 'email' => $email, 'perfil' => $perfil,
                'senha' => password_hash(self::SENHA, PASSWORD_DEFAULT),
                'trocar_senha' => 0, 'criado_em' => $agora,
            ]);
        }

        $cursos = [];
        $disciplinas = [];
        foreach ([
            MatrizDsm::CURSO => ['Banco de Dados Relacional' => 2, 'Desenvolvimento Web II' => 2, 'Engenharia de Software II' => 2, 'Estrutura de Dados' => 2],
            'Análise e Desenvolvimento de Sistemas' => ['Programação Orientada a Objetos' => 2, 'Redes de Computadores' => 3],
            'Automação Industrial' => ['Máquinas Elétricas' => 4, 'Sistemas Embarcados' => 5],
        ] as $curso => $lista) {
            $cursos[$curso] = Database::inserir('curso', ['nome' => $curso]);
            foreach ($lista as $nome => $semestre) {
                $disciplinas[] = Database::inserir('disciplina', ['id_curso' => $cursos[$curso], 'nome' => $nome, 'semestre' => $semestre]);
            }
        }
        MatrizDsm::carregar();

        $softwares = [];
        foreach (['VS Code', 'MySQL Workbench', 'Git', 'Node.js', 'XAMPP', 'Android Studio', 'Python', 'Docker', 'MongoDB', 'Cisco Packet Tracer', 'AutoCAD'] as $nome) {
            $softwares[$nome] = Database::inserir('software', ['nome' => $nome]);
        }
        $equipamentos = [];
        foreach (['Kit Arduino', 'Switch gerenciável', 'Osciloscópio'] as $nome) {
            $equipamentos[$nome] = Database::inserir('equipamento', ['nome' => $nome]);
        }

        $andares = [];
        foreach (['Térreo', '1º andar', '2º andar'] as $ordem => $nome) {
            $andares[$nome] = Database::inserir('andar', ['nome' => $nome, 'ordem' => $ordem]);
        }

        $labs = [];
        foreach ([
            ['Lab de Eletrônica', 'Térreo', 30, 15, 'tv', ['AutoCAD'], ['Kit Arduino' => 15, 'Osciloscópio' => 8], ''],
            ['Lab 101', '1º andar', 40, 21, 'projetor', ['VS Code', 'MySQL Workbench', 'MongoDB', 'Git', 'XAMPP'], [], ''],
            ['Lab 102', '1º andar', 40, 21, 'projetor', ['VS Code', 'Git', 'Node.js', 'Android Studio'], [], ''],
            ['Lab 103', '1º andar', 24, 24, 'tv', ['Cisco Packet Tracer'], ['Switch gerenciável' => 6], ''],
            ['Lab 201', '2º andar', 40, 21, 'projetor', ['VS Code', 'Git', 'Node.js', 'Python', 'Docker'], [], ''],
            ['Lab 202', '2º andar', 36, 30, 'projetor', ['VS Code', 'AutoCAD'], [], 'Troca dos computadores'],
        ] as [$nome, $andar, $capacidade, $computadores, $projecao, $doLab, $equip, $manutencao]) {
            $id = Database::inserir('laboratorio', [
                'nome' => $nome, 'id_andar' => $andares[$andar], 'capacidade' => $capacidade,
                'computadores' => $computadores, 'projecao' => $projecao, 'manutencao' => $manutencao,
                'lousa' => 'branca', 'tipo' => $nome === 'Lab de Eletrônica' ? 'Laboratório de eletrônica' : 'Laboratório de informática',
            ]);
            foreach ($doLab as $s) {
                Database::executar('INSERT INTO laboratorio_software (id_laboratorio, id_software) VALUES (?, ?)', [$id, $softwares[$s]]);
            }
            foreach ($equip as $e => $qtd) {
                Database::executar('INSERT INTO laboratorio_equipamento (id_laboratorio, id_equipamento, quantidade) VALUES (?, ?, ?)', [$id, $equipamentos[$e], $qtd]);
            }
            $labs[] = $id;
            [$disposicao, $porFileira] = [
                'Lab de Eletrônica' => ['bancadas', 6], 'Lab 103' => ['u', 8], 'Lab 201' => ['ilhas', 6], 'Lab 202' => ['fileiras', 6],
            ][$nome] ?? ['fileiras', 8];
            Database::atualizar('laboratorio', $id, ['disposicao' => $disposicao, 'por_fileira' => $porFileira,
                'chave' => "Na sala dos auxiliares docentes, chaveiro do $nome"]);
        }

        // Aulas fixas por semana: [dia (1 = seg), laboratório, período, professor, disciplina, turma]
        $grade = [
            [1, 1, 6, 1, 0, '2º DSM'], [1, 1, 7, 1, 0, '2º DSM'], [1, 2, 1, 2, 1, '2º DSM'], [1, 4, 2, 3, 6, '4º Automação'],
            [1, 0, 6, 4, 7, '5º Automação'], [2, 1, 1, 2, 4, '2º ADS'], [2, 3, 6, 3, 5, '3º ADS'], [2, 4, 4, 1, 2, '2º DSM'],
            [3, 2, 6, 2, 1, '2º DSM'], [3, 2, 7, 2, 1, '2º DSM'], [3, 4, 2, 1, 3, '2º DSM'], [4, 1, 3, 4, 7, '6º Automação'],
            [4, 2, 4, 3, 5, '3º ADS'], [5, 4, 6, 1, 0, '2º DSM'], [5, 1, 2, 2, 4, '2º ADS'], [6, 1, 1, 1, 2, '2º DSM'],
        ];
        $segunda = new \DateTimeImmutable('monday this week');
        foreach ($grade as $n => [$dia, $lab, $periodo, $prof, $disc, $turma]) {
            $serie = bin2hex(random_bytes(8));
            for ($semana = 0; $semana < 6; $semana++) {
                Database::inserir('reserva', [
                    'serie' => $serie, 'id_usuario' => $usuarios[$prof], 'id_laboratorio' => $labs[$lab],
                    'id_periodo' => $periodo, 'data' => $segunda->modify('+' . ($semana * 7 + $dia - 1) . ' days')->format('Y-m-d'),
                    'id_disciplina' => $disciplinas[$disc], 'observacao' => $turma,
                    'status' => 'aprovada', 'ocupa' => 1, 'criado_em' => $agora,
                ]);
            }
        }

        // Cada professor leciona as matérias das aulas que tem.
        $leciona = [];
        foreach ($grade as [, , , $prof, $disc]) {
            $leciona["$prof-$disc"] = [$usuarios[$prof], $disciplinas[$disc]];
        }
        $leciona['3-5'] = [$usuarios[3], $disciplinas[5]];
        foreach ($leciona as $par) {
            Database::executar('INSERT INTO usuario_disciplina (id_usuario, id_disciplina) VALUES (?, ?)', $par);
        }

        // Um pedido de série esperando a coordenação.
        $serie = bin2hex(random_bytes(8));
        for ($semana = 1; $semana <= 4; $semana++) {
            Database::inserir('reserva', [
                'serie' => $serie, 'id_usuario' => $usuarios[3], 'id_laboratorio' => $labs[1],
                'id_periodo' => 4, 'data' => $segunda->modify('+' . ($semana * 7 + 1) . ' days')->format('Y-m-d'),
                'id_disciplina' => $disciplinas[5], 'observacao' => '3º ADS, reposição',
                'status' => 'pendente', 'ocupa' => 1, 'criado_em' => $agora,
            ]);
        }

        Database::inserir('solicitacao', [
            'nome' => 'Elisa Prado', 'email' => 'elisa@demo.test',
            'mensagem' => 'Vou dar Redes de Computadores no próximo semestre.', 'criado_em' => $agora,
        ]);
        Database::executar('INSERT INTO config (chave, valor) VALUES (?, ?)', ['fim_semestre', $segunda->modify('+12 weeks')->format('Y-m-d')]);
    }
}
