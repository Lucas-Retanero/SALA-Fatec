// Tela inicial: saudação, próximas reservas e as salas de cada andar.
import { api, ehAdmin, sessao } from '../api.js';
import { dataLonga, diaSemana, hoje, paraData, semDomingo } from '../datas.js';
import { Icone, Vazio, Situacao } from '../ui/componentes.js';
import { CartaoSala, classePiso } from '../ui/sala.js';
import { FilaPedidos } from './reservas.js';

const simples = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const mes = new Intl.DateTimeFormat('pt-BR', { month: 'short' });

export const Inicio = {
    components: { Icone, Vazio, Situacao, CartaoSala, FilaPedidos },
    data: () => ({ grade: null, andares: [], minhas: null, pedidos: [], busca: '', andar: 0, erro: '' }),
    computed: {
        ehAdmin,
        nome: () => sessao.usuario.nome.trim().split(/\s+/)[0],
        pendentes: () => sessao.avisos.pendentes,
        dia: () => semDomingo(hoje()),
        rotuloDia() { return this.dia === hoje() ? 'hoje' : 'na segunda'; },
        proximas() { return (this.minhas ?? []).slice(0, 3); },
        materias: () => new Intl.ListFormat('pt-BR').format((sessao.usuario.disciplinas ?? []).map((d) => d.nome)),
        paradas() { return this.grade.laboratorios.filter((l) => l.manutencao).length; },
        salas() {
            const termo = simples(this.busca.trim());
            return (this.grade?.laboratorios ?? []).filter((l) => (!this.andar || l.id_andar === this.andar) && (!termo || [
                l.nome, l.andar, ...l.softwares.map((s) => s.nome), ...l.equipamentos.map((e) => e.nome),
            ].some((t) => simples(t).includes(termo))));
        },
    },
    created() { this.carregar(); },
    methods: {
        dataLonga, diaSemana, classePiso, hoje,
        numero: (data) => paraData(data).getDate(),
        mesDe: (data) => mes.format(paraData(data)).replace('.', ''),
        async carregar() {
            this.erro = '';
            try {
                const [grade, andares, reservas] = await Promise.all([
                    api('GET', `/grade?data=${this.dia}`),
                    api('GET', '/andares'),
                    api('GET', `/reservas?de=${hoje()}`),
                ]);
                this.pedidos = ehAdmin() ? await api('GET', `/reservas?escopo=todas&status=pendente&de=${hoje()}`) : [];
                this.grade = grade;
                this.andares = andares;
                this.minhas = reservas.filter((r) => !r.encerrada && ['aprovada', 'pendente'].includes(r.status));
            } catch (e) {
                this.erro = e.message;
            }
        },
        /** O que vem a seguir na sala, como no quadro da porta. */
        proxima(lab) {
            const p = this.grade.periodos.find((per) => !per.encerrado
                && this.grade.ocupacoes.some((o) => o.id_laboratorio === lab.id && o.id_periodo === per.id && o.status === 'aprovada'));
            if (!p) return '';
            const o = this.grade.ocupacoes.find((x) => x.id_laboratorio === lab.id && x.id_periodo === p.id && x.status === 'aprovada');
            return `${p.codigo} ${p.inicio}, ${o.minha ? 'sua aula' : o.professor}`;
        },
        piso(lab) { return classePiso(this.andares.find((a) => a.id === lab.id_andar)); },
        livres(lab) {
            if (lab.manutencao || this.grade.bloqueio) return 0;
            const ocupados = new Set(this.grade.ocupacoes.filter((o) => o.id_laboratorio === lab.id).map((o) => o.id_periodo));
            return this.grade.periodos.filter((p) => !p.encerrado && !ocupados.has(p.id)).length;
        },
    },
    template: `
    <div class="pagina">
        <section class="boas-vindas">
            <div>
                <h1>Olá, {{ nome }}</h1>
                <p>{{ dataLonga(hoje()) }}</p>
                <p v-if="materias" class="suas-materias">Você leciona {{ materias }}.</p>
            </div>
            <router-link class="botao grande" to="/reservar"><Icone nome="mais"/>Reservar um laboratório</router-link>
        </section>

        <nav v-if="ehAdmin && grade" class="painel-gestao" aria-label="Gestão do dia">
            <router-link to="/aprovacoes" :class="{ pede: pendentes }"><strong class="num">{{ pendentes }}</strong><span>esperando a sua resposta</span></router-link>
            <router-link to="/calendario"><strong class="num">{{ grade.ocupacoes.length }}</strong><span>reservas {{ rotuloDia }}</span></router-link>
            <router-link to="/laboratorios"><strong class="num">{{ paradas }}</strong><span>salas em manutenção</span></router-link>
            <div>
                <router-link class="botao pequeno" to="/laboratorios?nova=1"><Icone nome="mais"/>Nova sala</router-link>
                <router-link class="botao pequeno" to="/gestao/usuarios">Cadastrar professor</router-link>
            </div>
        </nav>

        <section v-if="pedidos.length" class="secao pedidos-inicio">
            <div class="secao-titulo">
                <h2>Pedidos para responder</h2>
                <router-link to="/aprovacoes">Ver todos</router-link>
            </div>
            <FilaPedidos :pedidos="pedidos" :limite="3" @mudou="carregar"/>
        </section>

        <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}
            <button type="button" class="botao pequeno" @click="carregar">Tentar de novo</button></p>
        <div v-else-if="!grade" class="esqueleto" style="height: 360px" aria-label="Carregando"></div>

        <div v-else class="inicio">
            <section class="secao">
                <div class="secao-titulo">
                    <h2>Salas</h2>
                    <div class="busca">
                        <Icone nome="busca"/>
                        <input type="search" class="entrada" v-model="busca" aria-label="Buscar sala" placeholder="Buscar sala ou programa">
                    </div>
                </div>
                <div class="alternar" role="group" aria-label="Andar">
                    <button type="button" :aria-pressed="!andar" @click="andar = 0">Todas</button>
                    <button v-for="a in andares" :key="a.id" type="button" :aria-pressed="andar === a.id" @click="andar = a.id">{{ a.nome }}</button>
                </div>
                <p v-if="grade.bloqueio" class="alerta atencao"><Icone nome="calendario"/>Sem reservas {{ rotuloDia }}: {{ grade.bloqueio }}.</p>
                <Vazio v-if="!salas.length" :titulo="busca ? 'Nada encontrado' : 'Nenhuma sala aqui'">
                    <p v-if="busca">Nenhuma sala combina com “{{ busca }}”.</p>
                    <router-link v-else-if="ehAdmin" class="botao" to="/laboratorios">Cadastrar salas</router-link>
                </Vazio>
                <div v-else class="salas">
                    <CartaoSala v-for="lab in salas" :key="lab.id" :lab="lab" :piso="piso(lab)" :livres="livres(lab)" :rotulo-dia="rotuloDia" :proxima="proxima(lab)"/>
                </div>
            </section>

            <aside>
                <div class="secao-titulo">
                    <h2>Próximas reservas</h2>
                    <router-link v-if="minhas.length" to="/reservas?minhas=1">Ver todas ({{ minhas.length }})</router-link>
                </div>
                <ul v-if="proximas.length" class="bloco proximas">
                    <li v-for="r in proximas" :key="r.id" class="proxima" :class="classePiso(r)">
                        <div class="folhinha num"><span>{{ diaSemana(r.data) }}</span><strong>{{ numero(r.data) }}</strong><span>{{ mesDe(r.data) }}</span></div>
                        <div class="proxima-texto">
                            <h3>{{ r.laboratorio }} <span class="andar-tag">{{ r.andar }}</span></h3>
                            <span class="num">{{ r.periodo }}, {{ r.inicio }} às {{ r.fim }}</span>
                            <span>{{ r.disciplina || r.observacao }}</span>
                            <span v-if="r.chave" class="chave-linha"><Icone nome="chave"/>{{ r.chave }}</span>
                            <Situacao v-if="r.status === 'pendente'" :status="r.status"/>
                        </div>
                    </li>
                </ul>
                <div v-else class="bloco">
                    <Vazio titulo="Nenhuma reserva ainda"><p>Diga o dia e o horário, e veja as salas livres.</p><router-link class="botao" to="/reservar">Reservar agora</router-link></Vazio>
                </div>
            </aside>
        </div>
    </div>`,
};
