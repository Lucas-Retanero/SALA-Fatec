// "Como funciona": o que aluno, professor e coordenação fazem no SALA.
import { api, sessao } from '../api.js';
import { Icone } from '../ui/componentes.js';
import { Marca } from '../ui/sala.js';

const PAPEIS = {
    aluno: {
        nome: 'Sou aluno', resumo: 'Ver onde e quando é a aula', icone: 'pessoa',
        pode: [
            ['calendario', 'Ver as aulas do dia', 'Hoje ou qualquer outro dia da semana, sem cadastro e sem senha.'],
            ['busca', 'Achar a sua aula', 'Filtre pelo seu curso ou busque pela disciplina, pelo professor ou pela sala.'],
            ['pino', 'Saber para onde ir', 'Cada aula mostra a sala e o andar, e cada andar tem a sua cor.'],
        ],
        passos: [
            ['Abra “Aulas de hoje”', 'O link está na tela de entrada. Não precisa fazer login.'],
            ['Escolha o seu curso', 'O sistema lembra a escolha neste aparelho.'],
            ['Confira o horário', 'As aulas aparecem em ordem, com a que está acontecendo em destaque.'],
            ['Vá até a sala', 'Siga a cor e o nome do andar.'],
        ],
        acao: ['/aulas', 'Ver as aulas de hoje'],
    },
    professor: {
        nome: 'Sou professor', resumo: 'Reservar o laboratório', icone: 'monitor',
        pode: [
            ['porta', 'Conhecer as salas', 'Lugares, computadores, programas instalados, equipamentos e a agenda de cada uma.'],
            ['mais', 'Reservar um ou vários horários', 'Em “Reservar”, diga o dia e o horário e escolha entre as salas livres.'],
            ['relogio', 'Repetir toda semana', 'O sistema confere cada data e avisa quais já estão ocupadas.'],
            ['lista', 'Acompanhar e cancelar', 'Em “Reservas” você vê, edita ou cancela o que marcou. O horário cancelado volta a ficar livre.'],
            ['sino', 'Receber avisos', 'O sino avisa quando um pedido é aprovado, negado ou cancelado.'],
        ],
        passos: [
            ['Entre com seu e-mail', 'No primeiro acesso, troque a senha temporária que a coordenação entregou.'],
            ['Diga quando é a aula', 'Em “Reservar”, escolha o dia e um ou mais horários.'],
            ['Escolha a sala', 'Filtre por programa, equipamento ou lugares e compare as plantas.'],
            ['Informe a matéria', 'Aparecem as que você leciona. É o que os alunos vão ver.'],
            ['Confirme', 'A reserva vale na hora ou vai para aprovação, conforme a regra da coordenação.'],
        ],
        acao: ['/reservar', 'Reservar um laboratório'],
    },
    coordenacao: {
        nome: 'Coordenação', resumo: 'Organizar salas e pedidos', icone: 'ajustes',
        pode: [
            ['caixa', 'Aprovar pedidos', 'Reservas que pedem autorização e professores pedindo acesso.'],
            ['predio', 'Cadastrar salas', 'Andares, laboratórios com foto, programas, equipamentos, quem pode reservar e manutenção.'],
            ['calendario', 'Fechar datas', 'Semestres letivos, feriados, recessos e os horários de cada dia da semana.'],
            ['ajustes', 'Definir regras', 'Quando há aprovação, com quanta antecedência e quantas reservas cada um pode ter.'],
            ['baixar', 'Tirar relatórios', 'Uso das salas e planilha de reservas.'],
        ],
        passos: [
            ['Cadastre os andares e as salas', 'Cada andar ganha uma cor, usada em todo o sistema.'],
            ['Dê acesso aos professores', 'Importe a planilha de professores, crie um por um ou aprove o pedido que chegar.'],
            ['Marque feriados e regras', 'Em “Gestão”.'],
            ['Responda os pedidos', 'Eles aparecem em “Aprovações”, e o professor é avisado.'],
        ],
        acao: ['/gestao', 'Abrir a gestão'],
    },
};

export const ComoFunciona = {
    components: { Icone, Marca },
    data() {
        const pedido = this.$route.query.sou;
        const inicial = sessao.usuario ? (sessao.usuario.perfil === 'Professor' ? 'professor' : 'coordenacao') : 'aluno';
        return { quem: PAPEIS[pedido] ? pedido : inicial, periodos: [], PAPEIS };
    },
    computed: {
        logado: () => !!sessao.usuario,
        papel() { return PAPEIS[this.quem]; },
        acao() {
            const [para, texto] = this.papel.acao;
            // Sem login, as telas de professor passam antes pela entrada.
            if (!this.logado && this.quem !== 'aluno') return ['/entrar', 'Entrar no sistema'];
            return [para, texto];
        },
    },
    async created() {
        try {
            this.periodos = (await api('GET', '/publico/aulas')).periodos;
        } catch {
            // Sem a lista de horários a página continua útil.
        }
    },
    template: `
    <div>
        <header v-if="!logado" class="topo">
            <router-link to="/entrar" class="topo-marca"><Marca claro/></router-link>
            <div class="topo-acoes">
                <router-link class="topo-botao" to="/aulas"><Icone nome="calendario"/><span>Aulas</span></router-link>
                <router-link class="topo-botao entrar" to="/entrar">Entrar</router-link>
            </div>
        </header>
        <main class="pagina">
            <div class="como-capa">
                <h1>Como funciona o Fatec SALA</h1>
                <p>É o sistema de reserva dos laboratórios. O professor marca o horário e a aula aparece para os alunos, com sala e andar.</p>
            </div>

            <div class="quem" role="group" aria-label="Quem é você">
                <button v-for="(p, chave) in PAPEIS" :key="chave" type="button" :aria-pressed="quem === chave" @click="quem = chave">
                    <Icone :nome="p.icone"/><strong>{{ p.nome }}</strong><span>{{ p.resumo }}</span>
                </button>
            </div>

            <div class="como-colunas">
                <section class="bloco"><div class="bloco-corpo secao">
                    <h2>O que você pode fazer</h2>
                    <ul class="pode">
                        <li v-for="[icone, titulo, texto] in papel.pode" :key="titulo">
                            <span><Icone :nome="icone"/></span>
                            <div><h3>{{ titulo }}</h3><p>{{ texto }}</p></div>
                        </li>
                    </ul>
                </div></section>
                <section class="bloco"><div class="bloco-corpo secao">
                    <h2>Passo a passo</h2>
                    <ol class="passos">
                        <li v-for="[titulo, texto] in papel.passos" :key="titulo">
                            <div><h3>{{ titulo }}</h3><p>{{ texto }}</p></div>
                        </li>
                    </ol>
                    <div><router-link class="botao primario grande" :to="acao[0]">{{ acao[1] }}</router-link></div>
                </div></section>
            </div>

            <section v-if="periodos.length" class="bloco"><div class="bloco-corpo secao">
                <h2>Horários das aulas</h2>
                <ul class="horarios-aula">
                    <li v-for="p in periodos" :key="p.id"><strong>{{ p.codigo }}</strong><span>{{ p.inicio }} às {{ p.fim }}</span></li>
                </ul>
            </div></section>
        </main>
    </div>`,
};
