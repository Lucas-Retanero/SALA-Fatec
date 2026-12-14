// Rotas e moldura do sistema (barra do topo, avisos e navegação no celular).
import { api, sessao, sair, ehAdmin, atualizarAvisos } from './api.js';
import { Icone, Torradas, Confirmacao } from './ui/componentes.js';
import { Entrar, Conta, Aulas, DefinirSenha } from './telas/acesso.js';
import { Marca } from './ui/sala.js';
import { Inicio } from './telas/inicio.js';
import { Portal } from './telas/portal.js';
import { Reservar } from './telas/reservar.js';
import { ComoFunciona } from './telas/como-funciona.js';
import { Grade } from './telas/grade.js';
import { Laboratorios, SemanaLab } from './telas/laboratorios.js';
import { Reservas, Aprovacoes } from './telas/reservas.js';
import { Gestao } from './telas/gestao.js';

const router = VueRouter.createRouter({
    history: VueRouter.createWebHashHistory(),
    scrollBehavior: (para, de) => (para.path !== de.path ? { top: 0 } : null),
    routes: [
        { path: '/entrar', component: Entrar, meta: { livre: true, titulo: 'Entrar' } },
        { path: '/definir-senha', component: DefinirSenha, meta: { publica: true, titulo: 'Criar senha' } },
        { path: '/aulas', component: Aulas, meta: { livre: true, titulo: 'Aulas' } },
        { path: '/como-funciona', component: ComoFunciona, meta: { publica: true, titulo: 'Como funciona' } },
        { path: '/', component: { components: { Inicio, Portal }, computed: { logado: () => !!sessao.usuario }, template: '<Inicio v-if="logado"/><Portal v-else/>' }, meta: { titulo: 'Início' } },
        { path: '/reservar', component: Reservar, meta: { titulo: 'Reservar' } },
        { path: '/calendario', component: Grade, meta: { titulo: 'Calendário' } },
        { path: '/reservas', component: Reservas, meta: { titulo: 'Reservas' } },
        { path: '/laboratorios', component: Laboratorios, meta: { titulo: 'Salas' } },
        { path: '/laboratorios/:id(\\d+)', component: SemanaLab, meta: { titulo: 'Sala' } },
        { path: '/aprovacoes', component: Aprovacoes, meta: { admin: true, titulo: 'Aprovações' } },
        { path: '/gestao/:aba?', component: Gestao, meta: { admin: true, titulo: 'Gestão' } },
        { path: '/conta', component: Conta, meta: { titulo: 'Minha conta' } },
        { path: '/:qualquer(.*)', redirect: '/' },
    ],
});

async function carregarUsuario() {
    if (sessao.token && !sessao.usuario) {
        try {
            sessao.usuario = await api('GET', '/me');
        } catch {
            sair();
        }
    }
}

router.beforeEach(async (para) => {
    await carregarUsuario();
    if (para.meta.publica) return true;
    if (para.meta.livre) return para.path === '/entrar' && sessao.usuario ? '/' : true;
    if (!sessao.usuario && para.path === '/') return true;
    if (!sessao.usuario) return { path: '/entrar', query: para.path === '/' ? {} : { ir: para.fullPath } };
    if (sessao.usuario.trocar_senha && para.path !== '/conta') return '/conta';
    if (para.meta.admin && !ehAdmin()) return '/';
    return true;
});

router.afterEach((para, de) => {
    document.title = `${para.meta.titulo || 'Início'} · Fatec SALA`;
    if (de === VueRouter.START_LOCATION || para.path !== de.path) atualizarAvisos();
});

const Moldura = {
    components: { Icone, Marca, Torradas, Confirmacao },
    data: () => ({ aberto: '' }),
    computed: {
        usuario: () => sessao.usuario,
        avisos: () => sessao.avisos,
        ehAdmin,
        comMoldura() { return !!sessao.usuario && !this.$route.meta.livre && this.$route.path !== '/definir-senha'; },
        itens() {
            // Com senha temporária só existe a tela de criar a senha.
            if (!sessao.usuario || sessao.usuario.trocar_senha) return [];
            const itens = [
                { para: '/', nome: 'Início', icone: 'casa' },
                { para: '/reservar', nome: 'Reservar', icone: 'mais' },
                { para: '/calendario', nome: 'Calendário', icone: 'calendario', soGrande: ehAdmin() },
                { para: '/laboratorios', nome: 'Salas', icone: 'porta' },
                { para: '/reservas', nome: ehAdmin() ? 'Reservas' : 'Minhas reservas', curto: 'Reservas', icone: 'lista' },
            ];
            if (ehAdmin()) {
                itens.push({ para: '/aprovacoes', nome: 'Aprovações', curto: 'Aprovar', icone: 'caixa', conta: sessao.avisos.pendentes });
                itens.push({ para: '/gestao', nome: 'Gestão', icone: 'ajustes' });
            }
            return itens;
        },
        iniciais() {
            const partes = sessao.usuario.nome.trim().split(/\s+/);
            return (partes[0][0] + (partes.length > 1 ? partes.at(-1)[0] : '')).toUpperCase();
        },
    },
    watch: {
        '$route.fullPath'() { this.aberto = ''; },
    },
    mounted() {
        this.fora = (e) => {
            if (this.aberto && !e.target.closest('.suspenso')) this.aberto = '';
        };
        this.tecla = (e) => {
            if (e.key === 'Escape') this.aberto = '';
        };
        document.addEventListener('click', this.fora);
        document.addEventListener('keydown', this.tecla);
        this.tique = setInterval(atualizarAvisos, 60000);
    },
    methods: {
        ativo(para) {
            return para === '/' ? this.$route.path === '/' : this.$route.path.startsWith(para);
        },
        async abrirAvisos() {
            this.aberto = this.aberto === 'avisos' ? '' : 'avisos';
            if (this.aberto && sessao.avisos.nao_lidas) {
                try {
                    await api('POST', '/notificacoes/lidas', {});
                    sessao.avisos.nao_lidas = 0;
                } catch {
                    // continua marcado como novo; tenta na próxima vez
                }
            }
        },
        sair() {
            sair();
            this.aberto = '';
            this.$router.push('/');
        },
        quando(t) {
            const [data, hora] = t.split(' ');
            return `${data.split('-').reverse().slice(0, 2).join('/')} ${hora.slice(0, 5)}`;
        },
    },
    template: `
        <a href="#conteudo" class="pular" @click.prevent="$refs.conteudo.focus()">Pular para o conteúdo</a>
        <header v-if="comMoldura" class="topo">
            <router-link to="/" class="topo-marca"><Marca claro/></router-link>
            <nav class="topo-nav" aria-label="Principal">
                <router-link v-for="i in itens" :key="i.para" :to="i.para" :class="{ ativo: ativo(i.para) }" :aria-current="ativo(i.para) ? 'page' : null">
                    {{ i.nome }}<span v-if="i.conta" class="contador">{{ i.conta }}</span>
                </router-link>
            </nav>
            <div class="topo-acoes">
                <router-link class="topo-botao" to="/como-funciona" title="Como funciona" aria-label="Como funciona">
                    <Icone nome="ajuda"/><span class="rotulo-ajuda">Ajuda</span>
                </router-link>
                <div class="suspenso">
                    <button type="button" class="topo-botao" :aria-expanded="aberto === 'avisos'" @click="abrirAvisos"
                            :aria-label="'Avisos' + (avisos.nao_lidas ? ', ' + avisos.nao_lidas + ' novos' : '')">
                        <Icone nome="sino"/><span v-if="avisos.nao_lidas" class="contador">{{ avisos.nao_lidas }}</span>
                    </button>
                    <div v-if="aberto === 'avisos'" class="painel painel-avisos">
                        <h2>Avisos</h2>
                        <p v-if="!avisos.itens.length" class="bloco-vazio">Nenhum aviso por enquanto.</p>
                        <ul v-else>
                            <li v-for="n in avisos.itens" :key="n.id">
                                <component :is="n.link ? 'router-link' : 'div'" :to="n.link || undefined">
                                    <span>{{ n.texto }}</span><small class="num">{{ quando(n.criado_em) }}</small>
                                </component>
                            </li>
                        </ul>
                    </div>
                </div>
                <div class="suspenso">
                    <button type="button" class="topo-botao avatar" :aria-expanded="aberto === 'conta'" aria-label="Minha conta"
                            @click="aberto = aberto === 'conta' ? '' : 'conta'">{{ iniciais }}</button>
                    <div v-if="aberto === 'conta'" class="painel">
                        <div class="painel-quem"><strong>{{ usuario.nome }}</strong><small>{{ usuario.email }}</small></div>
                        <router-link to="/conta"><Icone nome="pessoa"/>Minha conta</router-link>
                        <router-link v-if="ehAdmin" to="/aprovacoes"><Icone nome="caixa"/>Aprovações</router-link>
                        <router-link to="/aulas"><Icone nome="busca"/>Ver como os alunos veem</router-link>
                        <button type="button" @click="sair"><Icone nome="sair"/>Sair</button>
                    </div>
                </div>
            </div>
        </header>
        <div id="conteudo" ref="conteudo" tabindex="-1"><router-view/></div>
        <nav v-if="comMoldura && itens.length" class="abas" aria-label="Principal">
            <router-link v-for="i in itens" :key="i.para" :to="i.para" :class="{ ativo: ativo(i.para), 'so-grande': i.soGrande }" :aria-current="ativo(i.para) ? 'page' : null">
                <span class="abas-icone"><Icone :nome="i.icone"/><span v-if="i.conta" class="contador">{{ i.conta }}</span></span>
                {{ i.curto || i.nome }}
            </router-link>
        </nav>
        <Torradas/>
        <Confirmacao/>`,
};

const app = Vue.createApp(Moldura);
app.component('router-link', VueRouter.RouterLink);
app.use(router);
router.isReady().then(() => app.mount('#app'));
