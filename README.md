# Fatec SALA

Sistema de reserva de laboratórios: o aluno descobre onde é a aula, o professor reserva a sala e a coordenação organiza o uso. Projeto Interdisciplinar do 2º semestre de DSM, Fatec.

PHP 8, MySQL ou SQLite e Vue 3 sem etapa de build. Funciona no computador e no celular.

| Primeira tela, sem login | Reservar um laboratório |
|---|---|
| ![Primeira tela](docs/telas/inicio-publico.png) | ![Reserva guiada](docs/telas/reservar.png) |

| Calendário do dia | Aprovações |
|---|---|
| ![Calendário](docs/telas/calendario.png) | ![Aprovações](docs/telas/aprovacoes.png) |

| Ficha e agenda da sala | Entrar |
|---|---|
| ![Ficha da sala](docs/telas/sala.png) | ![Tela de entrada](docs/telas/login.png) |

As telas mostram dados fictícios.

## Quem usa e o que pode

| Função | Aluno | Professor | Coordenação | Administrador principal |
|---|:-:|:-:|:-:|:-:|
| Ver as aulas do dia, sem login | ✓ | ✓ | ✓ | ✓ |
| Ver salas e agenda, reservar, editar e cancelar as próprias | | ✓ | ✓ | ✓ |
| Reservar em nome de um professor e mexer em reservas de outros | | | ✓ | ✓ |
| Aprovar pedidos de reserva e de acesso | | | ✓ | ✓ |
| Cadastrar salas, calendário, regras, ver relatórios e atividade | | | ✓ | ✓ |
| Cadastrar, importar e desativar professores | | | ✓ | ✓ |
| Criar e alterar coordenadores, apagar usuários | | | | ✓ |

## Jornadas

### Aluno

1. Abre o sistema e já vê a aula que está acontecendo, ou a próxima.
2. Entra em **Aulas**, escolhe o dia, filtra pelo curso ou busca por disciplina, professor ou sala.
3. Vê a sala e o andar de cada aula. Cada andar tem sua cor. Não precisa de conta.

### Professor

**Primeiro acesso**

1. Pede acesso na tela de login, ou recebe a conta da coordenação.
2. Cria a senha pelo link do e-mail. Sem e-mail configurado, entra com a senha temporária e é obrigado a trocá-la.
3. Se esquecer a senha, pede um link em **Esqueceu a senha?** (precisa do e-mail configurado).

Toda senha escolhida pela pessoa precisa de 8 ou mais caracteres, com letra maiúscula, minúscula, número e caractere especial. A tela vai marcando o que já foi cumprido, e o servidor confere de novo.

**Reservar**

1. Em **Reservar**, escolhe o dia e um ou mais períodos (1M a 2N, separados por turno).
2. Filtra por programa, equipamento, lugares ou computadores e vê só as salas livres.
3. Informa a disciplina ou uma observação; a turma (ex.: "2º DSM") é preenchida pelo semestre da disciplina. Se quiser, repete toda semana e confere os conflitos antes de confirmar.
4. A reserva é confirmada na hora ou vai para aprovação, conforme a regra da coordenação.

Também dá para reservar pelo **Calendário** (salas × períodos do dia) ou pela página de cada sala (semana inteira).

**Acompanhar**

- **Minhas reservas:** próximas e histórico. Edita data, horário, sala ou disciplina de uma data, cancela uma, várias ou as próximas da série.
- **Sino:** avisa quando um pedido é aprovado ou negado, e quando a coordenação altera ou cancela uma reserva.
- **Salas:** onde pegar a chave, planta ilustrativa, foto, lugares, computadores, programas, equipamentos e restrições.
- **Minha conta:** dados, matérias e troca de senha.

### Coordenação

**No dia a dia**

1. O **Início** mostra os pedidos, com aprovar e negar ali mesmo, as reservas do dia e as salas em manutenção.
2. Em **Aprovações** (no celular, **Aprovar**), decide um a um ou todos de uma vez e cria o acesso de quem pediu.
3. Em **Reservas**, vê as de todos, edita ou cancela e informa o motivo.

**Preparar o semestre**, em **Gestão**

1. **Cadastros:** andares (com cor), cursos, disciplinas (com semestre), programas e equipamentos. **Carregar matriz do DSM** cadastra as disciplinas presenciais do curso.
2. **Salas:** lugares, disposição das mesas, foto, local da chave, manutenção e quais cursos podem reservar.
3. **Usuários:** um a um ou por planilha CSV (`nome;email;disciplinas`, com as disciplinas separadas por `|`).
4. **Calendário:** semestres letivos, feriados, recessos e períodos por dia da semana.
5. **Regras:** quando há aprovação, antecedência mínima e máxima e limite de reservas por professor.
6. **Relatórios** (com exportação em planilha) e **Atividade**, para acompanhar o uso.

### Administrador principal

Faz tudo o que a coordenação faz. Só ele cria ou altera outros coordenadores e apaga usuários sem histórico. É a conta criada na instalação.

## Regras de reserva

- Duas reservas não ocupam a mesma sala, data e período. O banco garante isso.
- Não há reserva aos domingos, em feriados, em horários que já terminaram ou em sala em manutenção.
- Semestre letivo, antecedência, limite por professor, aprovação e salas restritas valem para professores, não para a coordenação.
- Feriado, manutenção ou desativação que afete reservas pede confirmação, cancela e avisa os professores.

A coordenação também pode repetir uma reserva a cada 2 semanas, mudar a série inteira, substituir uma reserva existente (quem perde o horário é avisado), deixar um recado na tela de entrada, ligar o modo manutenção (professores só consultam) e limitar quantas semanas um professor repete.

## Como rodar

Precisa de PHP 8.1 ou mais novo com `pdo_mysql` (ou `pdo_sqlite`), `mbstring` e `openssl`. Não há etapa de build.

### Para experimentar, sem MySQL

No Windows, execute `bin\demo.bat` e abra <http://localhost:8000>.

Ou, no PowerShell:

```powershell
$env:FATEC_DB_DRIVER='sqlite'; php app/instalar.php --demo; php -S localhost:8000 -t front server.php
```

Os dados são fictícios. As contas aparecem no terminal (`coordenacao@demo.test`, `ana@demo.test`…) e a senha delas está em `app/Database/Demo.php`. Não use esse banco de demonstração em produção.

### Para valer, com MySQL

1. Se o seu usuário do MySQL tiver senha, crie `app/Database/config.local.php` (fica fora do git):

   ```php
   <?php
   return ['database' => ['mysql' => ['username' => 'root', 'password' => 'sua-senha']]];
   ```

2. Crie o banco e o administrador principal. A senha temporária aparece uma única vez:

   ```powershell
   php app/instalar.php seu@email.com
   ```

Se o banco foi criado por uma versão anterior, rode `php app/instalar.php --atualizar` (o `bin\iniciar.bat` já faz isso).

3. Suba o servidor com `bin\iniciar.bat` ou:

   ```powershell
   php -S localhost:8000 -t front server.php
   ```

O servidor embutido do PHP serve para desenvolvimento. Em um servidor de verdade, publique a pasta `front/` como raiz do site e faça `/api` apontar para `app/index.php`, com HTTPS.

## Ficha da sala

Cada laboratório guarda lugares, computadores, espelhamento (projetor, TV ou os dois), lousa, tipo de ambiente, localização, responsável, onde pegar a chave, restrições de uso, programas, equipamentos com quantidade, foto e disposição. O que não tiver campo próprio entra em "Outras informações", uma linha por item, como `Ar-condicionado: sim`.

Se o sistema antigo não registra lugares, a sala fica com capacidade 0 ("não informados").

Na edição da sala, **Desenhar lugar por lugar** abre uma grade em que cada quadrado vira computador, lugar sem computador ou espaço vazio. A quantidade de lugares pode ser marcada como estimativa.

### Trazer as salas de outro sistema

```bash
php app/importar_salas.php app/storage/salas.json
```

O arquivo é uma lista com `nome`, `andar`, `projecao` (`tv`, `projetor`, `ambos`, `nenhum`), `lousa` (`branca`, `giz`, `digital`, `nenhuma`), `computadores`, `lugares`, `planta`, `estimado`, `responsavel`, `observacoes`, `equipamentos` (textos separados por `;` viram programas) e `foto` (caminho da imagem a partir da pasta do arquivo). Andares que faltam são criados e salas com nome repetido são ignoradas. Guarde o arquivo em `app/storage/`, que fica fora do git.

## E-mail (opcional)

Com o [Resend](https://resend.com) configurado, quem ganha uma conta recebe um link para criar a própria senha, e a tela de login passa a redefinir senhas. Copie o exemplo abaixo para `app/Database/email.local.php` (fica fora do git):

```php
<?php
return ['email' => [
    'chave' => 're_...',
    'remetente' => 'Fatec SALA <no-reply@seu-dominio>',
    'site' => 'http://localhost:8000', // endereço usado nos links
]];
```

No servidor, use as variáveis `RESEND_API_KEY`, `EMAIL_FROM` e `APP_URL`. O remetente precisa ser de um domínio verificado no Resend; com `onboarding@resend.dev` os e-mails só chegam ao dono da conta. Sem configuração, o sistema mostra a senha temporária na tela.

O convite (a redefinição de senha segue o mesmo desenho, montado em `app/Services/EmailModelo.php`):

<img src="docs/telas/email-convite.png" alt="E-mail de convite do Fatec SALA" width="420">

## Com Docker (servidor)

Copie `.env.example` para `.env`, preencha o e-mail da coordenação e uma senha para o banco, e suba:

```powershell
docker compose up -d --build
```

Na primeira vez, a senha temporária do administrador aparece em:

```powershell
docker compose logs site
```

O sistema fica em <http://localhost:8080>. Em um servidor de verdade, coloque um proxy com HTTPS na frente e faça backup do volume `banco`. Para atualizar, rode o mesmo `up -d --build`: o banco é ajustado sem apagar nada.

## Testes

Testes da API de ponta a ponta. A primeira linha usa SQLite; a segunda cria um banco temporário no MySQL e apaga no final.

```powershell
php app/tests/api_test.php
```

```powershell
php app/tests/api_test.php mysql
```

## Organização

```
app/            API em PHP (rotas, controllers, serviços, banco, testes)
front/          interface em Vue 3, sem build
docker/         servidor e inicialização do contêiner
docs/telas/     imagens deste README
server.php      roteador do servidor de desenvolvimento
```

## Limitações conhecidas

- O e-mail serve só para criar e redefinir senha; os avisos de reserva ficam dentro do sistema.
- As logos oficiais da Fatec e do Centro Paula Souza não são usadas; a marca "Fatec SALA" é própria do projeto.
- A instalação com Docker ainda não foi executada de ponta a ponta.
- Não há importação das reservas de outro sistema.
