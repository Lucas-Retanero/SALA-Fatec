<?php
/**
 * Testes de ponta a ponta da API. Sobem um servidor PHP com um banco descartável.
 *
 *   php app/tests/api_test.php          (SQLite, não precisa de nada instalado)
 *   php app/tests/api_test.php mysql    (cria e apaga o banco fatec_sala_teste)
 */
declare(strict_types=1);

$driver = $argv[1] ?? 'sqlite';
$raiz = dirname(__DIR__, 2);
$porta = 8765;
$sqlite = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'fatec_sala_teste_' . getmypid() . '.sqlite';

putenv("FATEC_DB_DRIVER=$driver");
putenv("FATEC_DB_SQLITE=$sqlite");
putenv('FATEC_DB_NAME=fatec_sala_teste');
putenv('FATEC_JWT_SECRET=' . bin2hex(random_bytes(32)));
// Os e-mails vão para um Resend de mentira, que só anota o que recebeu.
$caixa = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'fatec_sala_emails_' . getmypid() . '.log';
$portaEmail = 8766;
putenv("FATEC_EMAIL_CAIXA=$caixa");
putenv("FATEC_EMAIL_API=http://127.0.0.1:$portaEmail/emails");
putenv('RESEND_API_KEY=chave-de-teste');
putenv('EMAIL_FROM=teste@fatec.test');
putenv('APP_URL=http://fatec.test');
putenv('FATEC_EMAIL=off');

require $raiz . '/app/bootstrap.php';
use App\Database\Database;
use App\Database\Instalador;

if ($driver === 'mysql') {
    Instalador::apagarBancoDeTeste();
}
Instalador::instalar('master@fatec.test', 'Master-teste-1', trocarSenha: false);

$servidor = proc_open(
    [PHP_BINARY, '-S', "127.0.0.1:$porta", '-t', "$raiz/front", "$raiz/server.php"],
    [1 => ['file', PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null', 'w'],
     2 => ['file', PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null', 'w']],
    $pipes
);
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $porta); $i++) {
    usleep(100000);
}

$falhas = 0;
$total = 0;

function api(string $metodo, string $rota, ?array $corpo = null, ?string $token = null): array
{
    global $porta;
    $headers = "Content-Type: application/json\r\n" . ($token ? "Authorization: Bearer $token\r\n" : '');
    $ctx = stream_context_create(['http' => [
        'method' => $metodo,
        'header' => $headers,
        'content' => $corpo === null ? '' : json_encode($corpo),
        'ignore_errors' => true,
        'timeout' => 20,
    ]]);
    $texto = file_get_contents("http://127.0.0.1:$porta/api$rota", false, $ctx);
    preg_match('#HTTP/\S+ (\d{3})#', http_get_last_response_headers()[0], $m);
    return [(int) $m[1], json_decode((string) $texto, true) ?? $texto];
}

function ok(bool $cond, string $nome, mixed $extra = null): void
{
    global $falhas, $total;
    $total++;
    if (!$cond) {
        $falhas++;
        echo "FALHOU  $nome\n";
        if ($extra !== null) {
            echo '        ', substr(json_encode($extra, JSON_UNESCAPED_UNICODE), 0, 400), "\n";
        }
    }
}

/** Próxima data (a partir de +$dias) que caia no dia da semana pedido (1 = segunda). */
function proximo(int $diaSemana, int $dias = 7): string
{
    $d = new DateTimeImmutable("today +$dias days");
    while ((int) $d->format('N') !== $diaSemana) {
        $d = $d->modify('+1 day');
    }
    return $d->format('Y-m-d');
}

function somar(string $data, int $dias): string
{
    return (new DateTimeImmutable($data))->modify("+$dias days")->format('Y-m-d');
}

try {
    // ---------- acesso ----------
    [$s] = api('POST', '/usuarios', ['nome' => 'Invasor', 'email' => 'x@x.test', 'perfil' => 'AdminMaster']);
    ok($s === 401, 'criar usuário exige login', $s);
    [$s] = api('GET', '/logs');
    ok($s === 401, 'log exige login', $s);
    [$s, $r] = api('POST', '/login', ['email' => 'master@fatec.test', 'senha' => 'errada']);
    ok($s === 401, 'senha errada é recusada', $r);
    [$s, $r] = api('POST', '/login', ['email' => 'MASTER@fatec.test', 'senha' => 'Master-teste-1']);
    ok($s === 200 && isset($r['token']), 'login do master', $r);
    $master = $r['token'];
    ok(!isset($r['usuario']['senha']), 'login não devolve o hash');

    // ---------- cadastros ----------
    [$s, $andar] = api('POST', '/andares', ['nome' => '1º andar', 'ordem' => 1], $master);
    ok($s === 201, 'criar andar', $andar);
    [$s] = api('PUT', "/andares/{$andar['id']}", ['nome' => '1º andar', 'ordem' => 1, 'cor' => 'xadrez'], $master);
    ok($s === 422, 'recusa cor de andar desconhecida', $s);
    [$s, $r] = api('PUT', "/andares/{$andar['id']}", ['nome' => '1º andar', 'ordem' => 1, 'cor' => 'verde'], $master);
    ok($s === 200 && $r['cor'] === 'verde', 'salva a cor do andar', $r);
    [$s, $r] = api('PUT', "/andares/{$andar['id']}", ['nome' => '1º andar', 'ordem' => 1, 'cor' => '#1F4E79'], $master);
    ok($s === 200 && $r['cor'] === '#1f4e79', 'aceita uma cor própria', $r);
    [$s] = api('PUT', "/andares/{$andar['id']}", ['nome' => '1º andar', 'ordem' => 1, 'cor' => '#ffee88'], $master);
    ok($s === 422, 'recusa cor clara demais', $s);
    [$s, $soft] = api('POST', '/softwares', ['nome' => 'VS Code'], $master);
    ok($s === 201, 'criar software', $soft);
    [$s, $equip] = api('POST', '/equipamentos', ['nome' => 'Arduino'], $master);
    ok($s === 201, 'criar equipamento', $equip);
    [$s, $curso] = api('POST', '/cursos', ['nome' => 'DSM'], $master);
    ok($s === 201, 'criar curso', $curso);
    [$s, $disc] = api('POST', '/disciplinas', ['nome' => 'Banco de Dados', 'id_curso' => $curso['id']], $master);
    ok($s === 201, 'criar disciplina', $disc);
    [$s, $lab] = api('POST', '/laboratorios', [
        'nome' => 'Lab 101', 'id_andar' => $andar['id'], 'capacidade' => 40, 'computadores' => 20,
        'projecao' => 'projetor', 'softwares' => [$soft['id']], 'equipamentos' => [['id' => $equip['id'], 'quantidade' => 5]],
    ], $master);
    ok($s === 201, 'criar laboratório', $lab);
    $idLab = $lab['id'];
    [$s, $r] = api('GET', "/laboratorios/$idLab", null, $master);
    ok($r['softwares'][0]['nome'] === 'VS Code' && $r['equipamentos'][0]['quantidade'] === 5, 'ficha traz software e equipamento', $r);
    api('PUT', "/laboratorios/$idLab", ['nome' => 'Lab 101', 'id_andar' => $andar['id'], 'capacidade' => 42], $master);
    [, $r] = api('GET', "/laboratorios/$idLab", null, $master);
    ok($r['capacidade'] === 42 && count($r['equipamentos']) === 1, 'editar lab não apaga o equipamento', $r);

    // ---------- usuários e senhas ----------
    $criarProf = function (string $nome, string $email) use ($master): array {
        [$s, $u] = api('POST', '/usuarios', ['nome' => $nome, 'email' => $email, 'perfil' => 'Professor'], $master);
        ok($s === 201 && strlen($u['senha_temporaria'] ?? '') >= 8, "criar $nome", $u);
        [, $l] = api('POST', '/login', ['email' => $email, 'senha' => $u['senha_temporaria']]);
        [$s] = api('GET', '/grade', null, $l['token']);
        ok($s === 403, 'senha temporária obriga a trocar antes de usar', $s);
        [$s, $t] = api('PUT', '/me/senha', ['atual' => $u['senha_temporaria'], 'nova' => 'Senha-nova-1'], $l['token']);
        ok($s === 200, 'trocar senha', $t);
        [$s] = api('GET', '/grade', null, $l['token']);
        ok($s === 401, 'token antigo cai após a troca', $s);
        return [$u['id'], $t['token']];
    };
    [$idAna, $ana] = $criarProf('Ana', 'ana@fatec.test');
    [$idBia, $bia] = $criarProf('Bia', 'bia@fatec.test');

    [$s] = api('PUT', "/usuarios/$idAna", ['nome' => 'Ana Lima', 'email' => 'ana@fatec.test', 'perfil' => 'Professor'], $master);
    [$s2] = api('POST', '/login', ['email' => 'ana@fatec.test', 'senha' => 'Senha-nova-1']);
    ok($s === 200 && $s2 === 200, 'editar usuário preserva a senha', [$s, $s2]);
    [$s] = api('POST', '/usuarios', ['nome' => 'Z', 'email' => 'z@fatec.test', 'perfil' => 'Admin'], $ana);
    ok($s === 403, 'professor não cria usuário', $s);
    [$s] = api('GET', '/logs', null, $ana);
    ok($s === 403, 'professor não lê o log', $s);

    // ---------- disposição da sala e matérias do professor ----------
    api('PUT', "/laboratorios/$idLab", ['disposicao' => 'ilhas', 'por_fileira' => 6], $master);
    [, $r] = api('GET', "/laboratorios/$idLab", null, $master);
    ok($r['disposicao'] === 'ilhas' && $r['por_fileira'] === 6, 'salva a disposição da sala', $r);
    [$s] = api('PUT', "/laboratorios/$idLab", ['disposicao' => 'roda'], $master);
    ok($s === 422, 'recusa disposição desconhecida', $s);
    [, $outra] = api('POST', '/disciplinas', ['nome' => 'Redes', 'id_curso' => $curso['id']], $master);
    api('PUT', "/usuarios/$idBia", ['nome' => 'Bia', 'email' => 'bia@fatec.test', 'perfil' => 'Professor', 'disciplinas' => [$disc['id']]], $master);
    [, $r] = api('GET', '/me', null, $bia);
    ok(count($r['disciplinas']) === 1 && $r['disciplinas'][0]['curso'] === 'DSM', 'professor vê suas matérias e o curso', $r);
    [$s, $r] = api('POST', '/reservas', [
        'slots' => [['id_laboratorio' => $idLab, 'data' => proximo(2, 21), 'id_periodo' => 1]], 'id_disciplina' => $outra['id'],
    ], $bia);
    ok($s === 422, 'recusa matéria que não é do professor', $r);
    api('PUT', "/usuarios/$idBia", ['nome' => 'Bia', 'email' => 'bia@fatec.test', 'perfil' => 'Professor', 'disciplinas' => []], $master);

    // ---------- reservas ----------
    [, $periodos] = api('GET', '/periodos', null, $ana);
    ok(count($periodos) === 7 && $periodos[0]['codigo'] === '1M', 'sete períodos da Fatec', $periodos);
    [$p1, $p2] = [$periodos[0]['id'], $periodos[1]['id']];
    $seg = proximo(1);
    $pedido = fn (array $slots, array $extra = []) => ['slots' => $slots, 'id_disciplina' => $disc['id']] + $extra;
    $slot = fn (string $data, int $p) => ['id_laboratorio' => $idLab, 'data' => $data, 'id_periodo' => $p];

    [$s, $r] = api('POST', '/reservas', $pedido([$slot($seg, $p1)]), $ana);
    ok($s === 201 && $r['status'] === 'aprovada', 'reserva única livre é confirmada na hora', $r);
    $idReservaAna = $r['ids'][0] ?? 0;
    [$s, $r] = api('POST', '/reservas', $pedido([$slot($seg, $p1)]), $bia);
    ok($s === 409, 'horário ocupado é recusado', $r);
    [$s, $r] = api('POST', '/reservas', $pedido([$slot($seg, $p2)], ['id_usuario' => $idAna]), $bia);
    ok($s === 201, 'outro período do mesmo dia funciona', $r);
    [, $r] = api('GET', "/reservas?escopo=minhas", null, $bia);
    ok(count($r) === 1 && $r[0]['id_usuario'] === $idBia, 'professor não reserva em nome de outro', $r);

    [$s] = api('POST', '/reservas', $pedido([$slot(somar('today', -7), $p1)]), $ana);
    ok($s === 409, 'data passada é recusada', $s);
    [$s] = api('POST', '/reservas', $pedido([$slot(proximo(7), $p1)]), $ana);
    ok($s === 409, 'domingo é recusado', $s);
    [$s] = api('POST', '/reservas', ['slots' => [$slot(somar($seg, 1), $p1)]], $ana);
    ok($s === 422, 'precisa de disciplina ou observação', $s);

    // série semanal
    $ter = proximo(2);
    [$s, $r] = api('POST', '/reservas/previa', $pedido([$slot($ter, $p1)], ['repetir_ate' => somar($ter, 21)]), $ana);
    ok($s === 200 && count($r['ocorrencias']) === 4, 'prévia mostra as 4 semanas', $r);
    api('POST', '/reservas', $pedido([$slot(somar($ter, 14), $p1)]), $bia);
    [$s, $r] = api('POST', '/reservas', $pedido([$slot($ter, $p1)], ['repetir_ate' => somar($ter, 21)]), $ana);
    ok($s === 409 && count(array_filter($r['ocorrencias'], fn ($o) => !$o['disponivel'])) === 1, 'série avisa o conflito', $r);
    [$s, $r] = api('POST', '/reservas', $pedido([$slot($ter, $p1)], ['repetir_ate' => somar($ter, 21), 'pular_conflitos' => true]), $ana);
    ok($s === 201 && count($r['ids']) === 3 && $r['status'] === 'pendente', 'série do professor fica pendente e pula o conflito', $r);
    $idsSerie = $r['ids'];
    [$s] = api('POST', '/reservas', $pedido([$slot($ter, $p1)]), $bia);
    ok($s === 409, 'pedido pendente segura o horário', $s);
    [$s] = api('POST', '/reservas/decidir', ['ids' => $idsSerie, 'decisao' => 'aprovar'], $ana);
    ok($s === 403, 'professor não aprova', $s);
    [$s] = api('POST', '/reservas/decidir', ['ids' => $idsSerie, 'decisao' => 'aprovar']);
    ok($s === 401, 'aprovar sem token não funciona', $s);
    [, $r] = api('GET', '/reservas?escopo=todas&status=pendente', null, $master);
    ok(count($r) === 3, 'recusa sem token não alterou nada', $r);
    [$s, $r] = api('POST', '/reservas/decidir', ['ids' => $idsSerie, 'decisao' => 'aprovar'], $master);
    ok($s === 200 && $r['total'] === 3, 'admin aprova a série', $r);
    [, $r] = api('GET', '/notificacoes', null, $ana);
    ok($r['nao_lidas'] >= 1, 'professor é avisado', $r);

    [$s] = api('POST', '/reservas/cancelar', ['ids' => [$idReservaAna]], $bia);
    ok($s === 403, 'não cancela reserva de outro', $s);
    [$s, $r] = api('POST', '/reservas/cancelar', ['ids' => [$idsSerie[1]], 'serie_futuras' => true], $ana);
    ok($s === 200 && $r['total'] === 2, 'cancela esta e as próximas da série', $r);
    [$s] = api('POST', '/reservas', $pedido([$slot(somar($ter, 7), $p1)]), $bia);
    ok($s === 201, 'horário cancelado volta a ficar livre', $s);

    [, $g] = api('GET', "/grade?data=$seg", null, $ana);
    $minhas = array_filter($g['ocupacoes'], fn ($o) => $o['minha']);
    ok(count($g['laboratorios']) === 1 && count($g['ocupacoes']) === 2 && count($minhas) === 1, 'grade do dia', $g);
    [, $w] = api('GET', "/laboratorios/$idLab/semana?inicio=$seg", null, $ana);
    ok(count($w['dias']) === 6 && $w['dias'][0] === $seg, 'semana de segunda a sábado', $w);

    // ---------- bloqueios e manutenção ----------
    $qui = proximo(4);
    api('POST', '/reservas', $pedido([$slot($qui, $p1)]), $ana);
    [$s, $r] = api('POST', '/bloqueios', ['inicio' => $qui, 'fim' => $qui, 'motivo' => 'Feriado'], $master);
    ok($s === 409 && $r['afetadas'] === 1, 'bloqueio avisa quantas reservas derruba', $r);
    [$s] = api('POST', '/bloqueios', ['inicio' => $qui, 'fim' => $qui, 'motivo' => 'Feriado', 'cancelar_reservas' => true], $master);
    ok($s === 201, 'bloqueio confirmado', $s);
    [$s, $r] = api('POST', '/reservas', $pedido([$slot($qui, $p2)]), $ana);
    ok($s === 409, 'feriado bloqueia reserva', $r);
    [$s] = api('DELETE', "/andares/{$andar['id']}", null, $master);
    ok($s === 409, 'não apaga andar com laboratório', $s);
    [$s] = api('DELETE', "/laboratorios/$idLab", null, $master);
    ok($s === 409, 'não apaga laboratório com histórico', $s);

    // ---------- configuração ----------
    [$s] = api('PUT', '/config', ['aprovacao' => 'sempre', 'limite_ativas' => 0], $ana);
    ok($s === 403, 'professor não muda as regras', $s);
    api('PUT', '/config', ['aprovacao' => 'sempre'], $master);
    [, $r] = api('POST', '/reservas', $pedido([$slot(proximo(5), $p1)]), $ana);
    ok(($r['status'] ?? '') === 'pendente', 'política "sempre" deixa pendente', $r);
    api('PUT', '/config', ['limite_ativas' => 1], $master);
    [$s] = api('POST', '/reservas', $pedido([$slot(proximo(5), $p2)]), $ana);
    ok($s === 422, 'limite de reservas ativas', $s);

    // ---------- pedido de acesso, público e relatórios ----------
    [$s] = api('POST', '/solicitacoes', ['nome' => 'Caio', 'email' => 'caio@fatec.test', 'mensagem' => 'Redes']);
    ok($s === 201, 'pedir acesso sem login', $s);
    [, $r] = api('GET', '/solicitacoes', null, $master);
    [$s, $u] = api('POST', "/solicitacoes/{$r[0]['id']}/aprovar", [], $master);
    ok($s === 200 && isset($u['senha_temporaria']), 'aprovar acesso cria o usuário', $u);
    [$s, $r] = api('GET', "/publico/aulas?data=$seg");
    ok($s === 200 && count($r['aulas']) === 2 && !isset($r['aulas'][0]['email']), 'aluno consulta sem login', $r);
    [$s, $r] = api('GET', '/relatorios/uso', null, $master);
    ok($s === 200 && isset($r['por_laboratorio']), 'relatório de uso', $r);
    [$s, $csv] = api('GET', '/relatorios/reservas.csv', null, $master);
    ok($s === 200 && is_string($csv) && str_contains($csv, 'Lab 101'), 'exportar CSV');
    [$s] = api('GET', '/nao-existe', null, $master);
    ok($s === 404, 'rota inexistente', $s);

    [$s] = api('PUT', "/usuarios/$idBia/ativo", ['ativo' => false], $master);
    [$s2] = api('GET', '/grade', null, $bia);
    ok($s === 200 && $s2 === 401, 'usuário desativado perde o acesso', [$s, $s2]);

    // ---------- planilha, edição e regras novas ----------
    api('PUT', '/config', ['aprovacao' => 'nunca', 'limite_ativas' => 0], $master);

    $csv = "nome;email;disciplinas\nDora Lima;dora@fatec.test;\nSem Arroba;errado;\nRepetida;dora@fatec.test;";
    [$s, $r] = api('POST', '/usuarios/importar', ['csv' => $csv], $master);
    ok($s === 200 && $r['validas'] === 1 && !isset($r['linhas'][0]['senha_temporaria']), 'importação só confere', $r);
    [$s, $r] = api('POST', '/usuarios/importar', ['csv' => $csv, 'confirmar' => true], $master);
    ok($s === 200 && isset($r['linhas'][0]['senha_temporaria']) && $r['linhas'][1]['erro'] !== '', 'importação cria os válidos', $r);
    [$s] = api('POST', '/usuarios/importar', ['csv' => $csv], $ana);
    ok($s === 403, 'professor não importa', $s);

    $ter = proximo(2, 35);
    [$s, $r] = api('POST', '/reservas', $pedido([$slot($ter, $p1)]), $ana);
    ok($s === 201, 'reserva para editar', $r);
    $idRes = $r['ids'][0] ?? 0;
    [, $minhas] = api('GET', '/reservas?de=' . $ter, null, $ana);
    ok(($minhas[0]['id_disciplina'] ?? null) === $disc['id'], 'lista traz a disciplina para a edição', $minhas[0] ?? null);
    api('POST', '/reservas', $pedido([$slot($ter, $p2)]), $ana);
    $mudar = fn (string $data, int $periodo, string $obs) =>
        ['id_laboratorio' => $idLab, 'data' => $data, 'id_periodo' => $periodo, 'observacao' => $obs];
    [$s, $r] = api('PUT', "/reservas/$idRes", $mudar($ter, $p1, 'Turma nova'), $ana);
    ok($s === 200, 'edita a descrição', $r);
    [$s, $r] = api('PUT', "/reservas/$idRes", $mudar($ter, $p2, 'x'), $ana);
    ok($s === 409, 'edição não passa por cima de outra reserva', $r);
    [$s, $r] = api('PUT', "/reservas/$idRes", $mudar(somar($ter, 1), $p1, 'x'), $ana);
    ok($s === 200, 'muda de dia', $r);
    [$s] = api('PUT', "/reservas/$idRes", $mudar($ter, $p1, 'x'), $bia);
    ok($s === 401 || $s === 403, 'não edita reserva alheia', $s);

    $cod = fn (string $dias) => ['codigo' => 'ZZ', 'inicio' => '05:00', 'fim' => '05:50', 'dias' => $dias];
    [$s, $per] = api('POST', '/periodos', $cod('6'), $master);
    ok($s === 201, 'período só de sábado', $per);
    [$s, $r] = api('POST', '/reservas', $pedido([$slot($ter, $per['id'])]), $ana);
    ok($s === 409, 'período de sábado não vale na terça', $r);
    [$s, $r] = api('POST', '/reservas', $pedido([$slot(proximo(6, 35), $per['id'])]), $ana);
    ok($s === 201, 'período de sábado vale no sábado', $r);

    api('PUT', '/config', ['antecedencia_min_horas' => 336], $master);
    [$s, $r] = api('POST', '/reservas', $pedido([$slot(proximo(3, 3), $p1)]), $ana);
    ok($s === 409, 'antecedência mínima', $r);
    api('PUT', '/config', ['antecedencia_min_horas' => 0], $master);

    [$s, $sem] = api('POST', '/semestres', ['nome' => 'Curto', 'inicio' => date('Y-m-d'), 'fim' => somar($ter, 3)], $master);
    ok($s === 201, 'cria semestre', $sem);
    [$s] = api('POST', '/semestres', ['nome' => 'Cruzado', 'inicio' => $ter, 'fim' => somar($ter, 40)], $master);
    ok($s === 409, 'semestres não se cruzam', $s);
    [$s, $r] = api('POST', '/reservas', $pedido([$slot(somar($ter, 14), $p1)]), $ana);
    ok($s === 409, 'fora do semestre', $r);
    [, $r] = api('GET', '/config', null, $ana);
    ok($r['fim_semestre'] === somar($ter, 3), 'série sugere o fim do semestre', $r);
    api('DELETE', "/semestres/{$sem['id']}", null, $master);

    [, $curso] = api('POST', '/cursos', ['nome' => 'Curso fechado'], $master);
    [$s, $r] = api('PUT', "/laboratorios/$idLab", ['cursos' => [$curso['id']], 'extras' => 'Ar: sim'], $master);
    ok($s === 200, 'restringe a sala', $r);
    [$s, $r] = api('POST', '/reservas', $pedido([$slot($ter, $p1)]), $ana);
    ok($s === 409 && str_contains($r['erro'], 'restrita'), 'sala restrita barra outro curso', $r);
    [$s, $r] = api('POST', '/reservas', $pedido([$slot($ter, $p1)]), $master);
    ok($s === 201, 'coordenação reserva sala restrita', $r);
    api('PUT', "/laboratorios/$idLab", ['cursos' => []], $master);

    [$s, $r] = api('POST', '/disciplinas/matriz-dsm', [], $master);
    ok($s === 200 && $r['total'] > 30, 'carrega a matriz do DSM', $r);
    [, $r] = api('POST', '/disciplinas/matriz-dsm', [], $master);
    ok($r['total'] === 0, 'carregar de novo não duplica a matriz', $r);
    [, $lista] = api('GET', '/disciplinas', null, $master);
    $web = array_values(array_filter($lista, fn ($d) => $d['nome'] === 'Desenvolvimento Web II'));
    ok(count($web) === 1 && $web[0]['semestre'] === 2, 'disciplina guarda o semestre', $web);
    [$s] = api('POST', '/disciplinas', ['nome' => 'X', 'id_curso' => $web[0]['id_curso'], 'semestre' => 20], $master);
    ok($s === 422, 'recusa semestre fora de 1 a 12', $s);
    api('PUT', "/laboratorios/$idLab", ['chave' => 'Chave verde, sala dos auxiliares'], $master);
    [, $lab] = api('GET', "/laboratorios/$idLab", null, $master);
    ok($lab['chave'] === 'Chave verde, sala dos auxiliares', 'sala guarda onde pegar a chave', $lab);

    $png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    [$s, $r] = api('PUT', "/laboratorios/$idLab/foto", ['imagem' => base64_encode('<?php')], $master);
    ok($s === 422, 'recusa arquivo que não é imagem', $r);
    [$s, $r] = api('PUT', "/laboratorios/$idLab/foto", ['imagem' => $png], $master);
    ok($s === 200 && $r['foto'] > 0, 'guarda a foto', $r);
    [$s, $bytes] = api('GET', "/fotos/$idLab");
    ok($s === 200 && is_string($bytes) && str_contains($bytes, 'PNG'), 'entrega a foto', $s);
    api('PUT', "/laboratorios/$idLab/foto", ['imagem' => ''], $master);
    [$s] = api('GET', "/fotos/$idLab");
    ok($s === 404, 'remove a foto', $s);

    for ($i = 0; $i < 6; $i++) {
        [$s] = api('POST', '/login', ['email' => 'ana@fatec.test', 'senha' => 'chute']);
    }
    ok($s === 429, 'muitas tentativas de login são barradas', $s);

    // Campos da sala que o sistema antigo tinha.
    [$s, $labs] = api('GET', '/laboratorios', null, $master);
    $ficha = ['lousa' => 'giz', 'projecao' => 'ambos', 'tipo' => 'Oficina', 'localizacao' => 'Bloco B', 'responsavel' => 'Auxiliar', 'restricoes' => 'Com auxiliar'];
    [$s, $r] = api('PUT', "/laboratorios/{$labs[0]['id']}", $ficha, $master);
    [, $lida] = api('GET', "/laboratorios/{$labs[0]['id']}", null, $master);
    ok($s === 200 && array_intersect_key($lida, $ficha) == $ficha, 'guarda a ficha completa da sala', $r);
    [$s] = api('PUT', "/laboratorios/{$labs[0]['id']}", ['lousa' => 'quadro-negro'], $master);
    ok($s === 422, 'recusa lousa desconhecida', $s);
    [$s, $r] = api('GET', '/reservas/resumo', null, $master);
    ok($s === 200 && isset($r['total'], $r['ativas']), 'resumo das reservas', $r);
    [$s, $r] = api('PUT', '/me', ['nome' => 'Coordenação DSM', 'ramal' => '214'], $master);
    ok($s === 200 && $r['ramal'] === '214', 'a pessoa atualiza nome e ramal', $r);
    $inventario = [['nome' => 'Sala Teste', 'andar' => '3º Andar', 'projecao' => 'tv', 'lousa' => 'giz', 'computadores' => '20 notebooks',
        'observacoes' => 'Chave na coordenação', 'equipamentos' => ['Figma; Gimp.', 'Consultar o auxiliar']]];
    $r = App\Database\ImportadorSalas::importar($inventario);
    $r2 = App\Database\ImportadorSalas::importar($inventario);
    ok($r['criadas'] === 1 && $r2['criadas'] === 0, 'importa salas sem duplicar', [$r, $r2]);
    [, $todas] = api('GET', '/laboratorios', null, $master);
    $sala = array_values(array_filter($todas, fn ($l) => $l['nome'] === 'Sala Teste'))[0];
    ok($sala['computadores'] === 20 && $sala['capacidade'] === 0 && count($sala['softwares']) === 2
        && $sala['chave'] === 'Chave na coordenação' && str_contains($sala['extras'], 'Computadores: 20 notebooks'), 'sala importada com a ficha inteira', $sala);
    // Regras que o sistema antigo também tinha.
    [$s] = api('PUT', '/config', ['aviso_login' => 'Semana de provas', 'manutencao_sistema' => 'voltamos às 14h', 'max_repeticoes' => 4], $master);
    [, $r] = api('GET', '/acesso');
    ok($s === 200 && $r['aviso'] === 'Semana de provas' && $r['manutencao'] === 'voltamos às 14h', 'recado e manutenção chegam à tela de entrada', $r);
    [, $gente] = api('GET', '/usuarios', null, $master);
    ok((bool) array_filter($gente, fn ($u) => $u['ultimo_acesso'] !== ''), 'guarda o último acesso', $gente);
    api('POST', '/usuarios', ['nome' => 'Rita Melo', 'email' => 'rita@fatec.test', 'perfil' => 'Professor'], $master);
    Database::executar('UPDATE usuario SET trocar_senha = 0, senha = ? WHERE email = ?', [password_hash('Senha-nova-1', PASSWORD_DEFAULT), 'rita@fatec.test']);
    [, $r] = api('POST', '/login', ['email' => 'rita@fatec.test', 'senha' => 'Senha-nova-1']);
    $rita = $r['token'];
    [$s, $r] = api('POST', '/reservas/previa', ['slots' => []], $rita);
    ok($s === 503, 'em manutenção o professor não mexe em reservas', [$s, $r]);
    [$s] = api('GET', '/reservas', null, $rita);
    ok($s === 200, 'mas continua consultando', $s);
    api('PUT', '/config', ['manutencao_sistema' => '', 'aviso_login' => ''], $master);

    [, $labs] = api('GET', '/laboratorios', null, $master);
    $dia = new DateTimeImmutable('next monday +3 weeks');
    $slot = ['id_laboratorio' => $labs[0]['id'], 'data' => $dia->format('Y-m-d'), 'id_periodo' => (int) Database::valor("SELECT id FROM periodo WHERE codigo = '1M'")];
    Database::executar('DELETE FROM semestre');
    Database::executar('DELETE FROM bloqueio');
    [, $r] = api('POST', '/reservas/previa', ['slots' => [$slot], 'repetir_ate' => $dia->modify('+10 weeks')->format('Y-m-d')], $rita);
    ok(count($r['ocorrencias'] ?? []) === 4, 'respeita o máximo de semanas do professor', $r);
    [$s] = api('POST', '/reservas', ['slots' => [$slot], 'observacao' => 'Aula'], $rita);
    [$s2] = api('POST', '/reservas', ['slots' => [$slot], 'observacao' => 'Evento'], $master);
    [$s3, $r] = api('POST', '/reservas', ['slots' => [$slot], 'observacao' => 'Evento', 'substituir' => true], $master);
    ok($s < 300 && $s2 === 409 && $s3 < 300, 'coordenação substitui uma reserva existente', [$s, $s2, $s3, $r]);
    [, $minhas] = api('GET', '/reservas', null, $rita);
    ok(($minhas[0]['status'] ?? '') === 'cancelada', 'quem perdeu o horário vê o cancelamento', $minhas);

    $quinta = new DateTimeImmutable('next thursday +1 week');
    $p1 = (int) Database::valor("SELECT id FROM periodo WHERE codigo = '1M'");
    $p2 = (int) Database::valor("SELECT id FROM periodo WHERE codigo = '2M'");
    $de = fn (int $semanas) => $quinta->modify("+$semanas weeks")->format('Y-m-d');
    [$s, $r] = api('POST', '/reservas', ['slots' => [['id_laboratorio' => $labs[0]['id'], 'data' => $de(0), 'id_periodo' => $p1]],
        'repetir_ate' => $de(4), 'intervalo' => 2, 'observacao' => 'Quinzenal'], $master);
    ok($s < 300 && count($r['ids']) === 3, 'repete a cada duas semanas', $r);
    $primeira = $r['ids'][0];
    [$s, $e] = api('PUT', "/reservas/$primeira", ['id_laboratorio' => $labs[0]['id'], 'data' => $de(0), 'id_periodo' => $p2,
        'observacao' => 'Quinzenal B', 'serie_futuras' => true], $master);
    ok($s === 200 && (int) Database::valor("SELECT COUNT(*) FROM reserva WHERE id_periodo = ? AND observacao = 'Quinzenal B'", [$p2]) === 3, 'edita a série inteira', [$s, $e]);

    $sala = ['nome' => 'Sala Desenhada', 'id_andar' => (int) Database::valor('SELECT id FROM andar ORDER BY id'), 'capacidade' => 3, 'computadores' => 1, 'planta' => 'cm.m'];
    [$s, $r] = api('POST', '/laboratorios', $sala, $master);
    [, $lida] = api('GET', "/laboratorios/{$r['id']}", null, $master);
    ok($s < 300 && $lida['planta'] === 'cm.m', 'guarda o desenho lugar a lugar', [$s, $r, $lida]);
    [$s] = api('PUT', "/laboratorios/{$r['id']}", ['planta' => '<svg>'], $master);
    ok($s === 422, 'recusa desenho inválido', $s);

    [$s, $r] = api('GET', '/acesso');
    ok($s === 200 && $r['email'] === false, 'tela de login sabe se há e-mail', $r);

    // Envio de e-mail ligado: outro servidor, apontando para o Resend de mentira.
    $nulo = PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null';
    $saidas = [1 => ['file', $nulo, 'w'], 2 => ['file', $nulo, 'w']];
    putenv('FATEC_EMAIL=on');
    $falso = proc_open([PHP_BINARY, '-S', "127.0.0.1:$portaEmail", __DIR__ . '/resend_falso.php'], $saidas, $canos1);
    $comEmail = proc_open([PHP_BINARY, '-S', '127.0.0.1:8767', '-t', "$raiz/front", "$raiz/server.php"], $saidas, $canos2);
    $extras = [$falso, $comEmail];
    foreach ([$portaEmail, 8767] as $porto) {
        for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $porto); $i++) {
            usleep(100000);
        }
    }
    $porta = 8767;
    $ultimo = function () use ($caixa): array {
        $linhas = is_file($caixa) ? file($caixa, FILE_IGNORE_NEW_LINES) : [];
        return $linhas ? json_decode(end($linhas), true) : [];
    };
    $codigoDe = fn (array $m) => preg_match('/codigo=([0-9a-f]{64})/', $m['text'] ?? '', $achado) ? $achado[1] : '';

    [$s, $novo] = api('POST', '/usuarios', ['nome' => 'Nina Alves', 'email' => 'nina@fatec.test', 'perfil' => 'Professor'], $master);
    ok($s < 300 && !empty($novo['email_enviado']) && !isset($novo['senha_temporaria']), 'conta nova recebe convite, sem senha na tela', $novo);
    $m = $ultimo();
    ok(($m['to'] ?? []) === ['nina@fatec.test'] && str_contains($m['text'], 'http://fatec.test/#/definir-senha'), 'convite vai para a pessoa, com o link', $m);
    $codigo = $codigoDe($m);
    [$s] = api('POST', '/senha/definir', ['codigo' => $codigo, 'nova' => 'curta']);
    ok($s === 422, 'link não aceita senha fraca', $s);
    foreach (['maiúscula' => 'senha-nova-1', 'minúscula' => 'SENHA-NOVA-1', 'número' => 'Senha-nova-x', 'caractere especial' => 'SenhaNova12'] as $falta => $fraca) {
        [$s] = api('POST', '/senha/definir', ['codigo' => $codigo, 'nova' => $fraca]);
        ok($s === 422, "senha sem $falta é recusada", $s);
    }
    [$s, $r] = api('POST', '/senha/definir', ['codigo' => $codigo, 'nova' => 'Senha-nova-1']);
    ok($s === 200, 'cria a senha pelo link', $r);
    [$s] = api('POST', '/senha/definir', ['codigo' => $codigo, 'nova' => 'Senha-nova-2']);
    ok($s === 422, 'link só funciona uma vez', $s);
    [$s, $r] = api('POST', '/login', ['email' => 'nina@fatec.test', 'senha' => 'Senha-nova-1']);
    ok($s === 200 && !$r['usuario']['trocar_senha'], 'entra com a senha criada', $r);

    $antes = count(file($caixa));
    [$s] = api('POST', '/senha/esqueci', ['email' => 'ninguem@fatec.test']);
    ok($s === 200 && count(file($caixa)) === $antes, 'e-mail desconhecido não recebe nada e a resposta é igual', $s);
    api('POST', '/senha/esqueci', ['email' => 'nina@fatec.test']);
    api('POST', '/senha/esqueci', ['email' => 'nina@fatec.test']);
    ok(count(file($caixa)) === $antes + 1, 'um pedido de senha por vez', count(file($caixa)) - $antes);
    $codigo = $codigoDe($ultimo());
    Database::executar('UPDATE link_senha SET expira = ?', [time() - 1]);
    [$s] = api('POST', '/senha/definir', ['codigo' => $codigo, 'nova' => 'Senha-nova-3']);
    ok($s === 422, 'link vencido é recusado', $s);

    [, $r] = api('POST', "/usuarios/{$novo['id']}/redefinir-senha", [], $master);
    ok(!empty($r['email_enviado']) && !isset($r['senha_temporaria']), 'redefinição da coordenação vai por e-mail', $r);
    [, $r] = api('POST', '/usuarios/importar', ['csv' => 'Otto Reis;otto@fatec.test', 'confirmar' => true], $master);
    ok(!empty($r['linhas'][0]['email_enviado']) && $ultimo()['to'] === ['otto@fatec.test'], 'planilha envia os convites', $r);
    $porta = 8765;
} finally {
    foreach ($extras ?? [] as $extra) {
        proc_terminate($extra);
        proc_close($extra);
    }
    @unlink($caixa);
    proc_terminate($servidor);
    proc_close($servidor);
    if ($driver === 'mysql') {
        Instalador::apagarBancoDeTeste();
    } else {
        Database::desconectar();
        @unlink($sqlite);
    }
}

echo $falhas ? "\n$falhas de $total verificações falharam ($driver).\n" : "$total verificações passaram ($driver).\n";
exit($falhas ? 1 : 0);
