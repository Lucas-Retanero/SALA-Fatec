// Calendário: o mês para escolher o dia e o quadro de salas × horários.
import { api } from '../api.js';
import { dataCurta, dataLonga, diaSemana, hoje, segundaDe, semDomingo, somarDias, paraData } from '../datas.js';
import { Icone, Janela, Vazio } from '../ui/componentes.js';
import { Bandeja, Ficha, JanelaOcupacao, JanelaReservar, alternarSlot, chaveSlot, pressionado } from '../ui/reserva.js';
import { MiniCalendario, classePiso, listarAndares } from '../ui/sala.js';

const diaValido = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso : hoje());
const simples = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const Grade = {
    components: { Icone, Janela, Vazio, Bandeja, Ficha, JanelaOcupacao, JanelaReservar, MiniCalendario },
    data() {
        return {
            dia: semDomingo(diaValido(this.$route.query.dia)),
            dados: null, erro: '',
            andar: '', software: '', busca: '', soLivres: false,
            selecao: [],
            reservando: false, aberta: null, ficha: null,
            estreito: false, lateral: false, mostrarFiltros: false, relogio: new Date(), pisos: [],
        };
    },
    computed: {
        semanaDias() {
            const segunda = segundaDe(this.dia);
            return [0, 1, 2, 3, 4, 5].map((i) => somarDias(segunda, i));
        },
        ehHoje() { return this.dados?.data === hoje(); },
        filtrosAtivos() { return [this.busca.trim(), this.andar, this.software, this.soLivres].filter(Boolean).length; },
        softwares() {
            const todos = new Map();
            for (const l of this.dados?.laboratorios ?? []) for (const s of l.softwares) todos.set(s.id, s.nome);
            return [...todos].sort((a, b) => a[1].localeCompare(b[1]));
        },
        mapa() {
            const m = {};
            for (const o of this.dados?.ocupacoes ?? []) m[`${o.id_laboratorio}|${o.id_periodo}`] = o;
            return m;
        },
        marcados() { return new Set(this.selecao.map((s) => s.chave)); },
        labs() {
            const termo = simples(this.busca.trim());
            return (this.dados?.laboratorios ?? []).filter((l) => {
                if (this.andar && l.id_andar !== this.andar) return false;
                if (this.software && !l.softwares.some((s) => s.id === this.software)) return false;
                if (this.soLivres && !this.dados.periodos.some((p) => this.celula(l, p).tipo === 'livre')) return false;
                if (!termo) return true;
                const textos = [l.nome, ...l.softwares.map((s) => s.nome)];
                for (const p of this.dados.periodos) {
                    const o = this.mapa[`${l.id}|${p.id}`];
                    if (o) textos.push(o.professor, o.disciplina, o.observacao);
                }
                return textos.some((t) => simples(t).includes(termo));
            });
        },
        andares() {
            return (this.dados?.andares ?? [])
                .map((a) => ({ ...a, piso: classePiso(this.pisos.find((p) => p.id === a.id)), labs: this.labs.filter((l) => l.id_andar === a.id) }))
                .filter((a) => a.labs.length);
        },
        totalLivres() {
            let n = 0;
            for (const l of this.labs) for (const p of this.dados.periodos) if (this.celula(l, p).tipo === 'livre') n++;
            return n;
        },
    },
    watch: {
        dia() {
            this.$router.replace({ query: this.dia === hoje() ? {} : { dia: this.dia } });
            this.carregar();
        },
    },
    created() {
        this.carregar();
        listarAndares().then((a) => { this.pisos = a; }).catch(() => {});
    },
    mounted() {
        this.media = matchMedia('(max-width: 859px)');
        this.larga = matchMedia('(min-width: 1180px)');
        this.medir = () => { this.estreito = this.media.matches; this.lateral = this.larga.matches; };
        this.media.addEventListener('change', this.medir);
        this.larga.addEventListener('change', this.medir);
        this.medir();
        this.tique = setInterval(() => { this.relogio = new Date(); }, 60000);
    },
    beforeUnmount() {
        this.media.removeEventListener('change', this.medir);
        this.larga.removeEventListener('change', this.medir);
        clearInterval(this.tique);
    },
    methods: {
        dataCurta, dataLonga, diaSemana, hoje,
        async carregar() {
            const dia = this.dia;
            this.erro = '';
            try {
                const dados = await api('GET', `/grade?data=${dia}`);
                if (dia === this.dia) this.dados = dados;
            } catch (e) {
                this.erro = e.message;
            }
        },
        mudarDia(dias) {
            let d = somarDias(this.dia, dias);
            if (paraData(d).getDay() === 0) d = somarDias(d, dias > 0 ? 1 : -1);
            this.dia = d;
        },
        escolher(valor) {
            if (valor) this.dia = semDomingo(valor);
        },
        agora(p) {
            const hm = this.relogio.toTimeString().slice(0, 5);
            return this.ehHoje && p.inicio <= hm && hm < p.fim;
        },
        /** Estado de um cruzamento laboratório × período no dia carregado. */
        celula(lab, p) {
            const oc = this.mapa[`${lab.id}|${p.id}`];
            if (oc) return { tipo: oc.status === 'pendente' ? 'pendente' : oc.minha ? 'minha' : 'ocupada', oc };
            if (lab.restrita) return { tipo: 'fechada', motivo: 'Restrita' };
            if (lab.manutencao) return { tipo: 'fechada', motivo: 'Manutenção' };
            if (this.dados.bloqueio) return { tipo: 'fechada', motivo: this.dados.bloqueio };
            if (p.encerrado) return { tipo: 'fechada', motivo: 'Encerrado' };
            const marcada = this.marcados.has(chaveSlot(lab.id, this.dados.data, p.id));
            return { tipo: marcada ? 'marcada' : 'livre' };
        },
        clicar(lab, p) {
            const c = this.celula(lab, p);
            if (c.oc) this.aberta = { ocupacao: c.oc, laboratorio: lab, periodo: p };
            else if (c.tipo === 'livre' || c.tipo === 'marcada') alternarSlot(this.selecao, lab, this.dados.data, p);
        },
        rotulo(lab, p) {
            const c = this.celula(lab, p);
            const base = `${lab.nome}, ${p.codigo}, ${p.inicio} às ${p.fim}`;
            if (c.oc) {
                const estado = c.tipo === 'pendente' ? 'aguardando aprovação' : 'reservado';
                return `${base}: ${estado} para ${c.oc.professor}. Ver detalhes`;
            }
            if (c.tipo === 'fechada') return `${base}: indisponível, ${c.motivo}`;
            return `${base}: livre`;
        },
        setas(e) {
            const passo = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
            const atual = e.target.closest('[data-l]');
            if (!passo || !atual) return;
            e.preventDefault();
            let l = Number(atual.dataset.l);
            let c = Number(atual.dataset.c);
            const quadro = atual.closest('table');
            for (;;) {
                l += passo[0];
                c += passo[1];
                const alvo = quadro.querySelector(`[data-l="${l}"][data-c="${c}"]`);
                if (!alvo) return;
                if (!alvo.disabled) return alvo.focus();
            }
        },
        linha(lab) { return this.labs.indexOf(lab); },
        pressionado,
        concluir() {
            this.reservando = false;
            this.selecao = [];
            this.carregar();
        },
    },
    template: `
    <div class="pagina pagina-larga">
        <div class="cal" :class="{ 'com-lateral': lateral }">
        <aside v-if="lateral" class="cal-lateral" aria-label="Escolher o dia">
            <MiniCalendario :dia="dia" @escolher="escolher"/>
            <div class="bloco legenda">
                <span class="chave livre">Livre: toque para marcar</span>
                <span class="chave minha">Sua reserva</span>
                <span class="chave ocupada">Ocupado</span>
                <span class="chave pendente">Aguardando aprovação</span>
                <span class="chave fechada">Indisponível</span>
            </div>
        </aside>
        <div class="cal-principal">
        <div class="barra-dia">
            <h1>{{ dataLonga(dia) }}</h1>
            <div class="navegar-dia">
                <button type="button" class="botao icone-so" aria-label="Dia anterior" @click="mudarDia(-1)"><Icone nome="esquerda"/></button>
                <button type="button" class="botao" :disabled="dia === hoje()" @click="escolher(hoje())">Hoje</button>
                <button type="button" class="botao icone-so" aria-label="Próximo dia" @click="mudarDia(1)"><Icone nome="direita"/></button>
                <template v-if="estreito">
                    <label class="botao icone-so escolher-data">
                        <Icone nome="calendario"/>
                        <input type="date" aria-label="Escolher data" :value="dia" @change="escolher($event.target.value)"
                               @click="$event.target.showPicker?.()">
                    </label>
                    <button type="button" class="botao filtrar" aria-controls="filtros-extras" :aria-expanded="mostrarFiltros"
                            @click="mostrarFiltros = !mostrarFiltros">
                        <Icone nome="ajustes"/>Filtros<span v-if="filtrosAtivos" class="contador">{{ filtrosAtivos }}</span>
                    </button>
                </template>
                <input v-else-if="!lateral" type="date" class="entrada" aria-label="Escolher data" :value="dia" @change="escolher($event.target.value)">
            </div>
        </div>

        <div class="filtros">
            <div v-if="!lateral" class="alternar dias" role="group" aria-label="Dias da semana">
                <button v-for="d in semanaDias" :key="d" type="button" :aria-pressed="d === dia" @click="dia = d">
                    {{ diaSemana(d) }} <span class="num">{{ dataCurta(d).slice(0, 2) }}</span>
                </button>
            </div>
            <div v-show="!estreito || mostrarFiltros" id="filtros-extras" class="filtros-extras">
            <div class="busca">
                <Icone nome="busca"/>
                <input type="search" class="entrada" v-model="busca" aria-label="Buscar" placeholder="Buscar sala, professor ou disciplina">
            </div>
            <select class="entrada" v-model="andar" aria-label="Andar">
                <option value="">Andar: todos</option>
                <option v-for="a in dados?.andares" :key="a.id" :value="a.id">{{ a.nome }}</option>
            </select>
            <select class="entrada" v-model="software" aria-label="Software instalado">
                <option value="">Software: todos</option>
                <option v-for="[id, nome] in softwares" :key="id" :value="id">{{ nome }}</option>
            </select>
            <label class="marcar"><input type="checkbox" v-model="soLivres"><span>Só com horário livre</span></label>
            </div>
        </div>

        <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}
            <button type="button" class="botao pequeno" @click="carregar">Tentar de novo</button></p>
        <div v-else-if="!dados" class="esqueleto" style="height: 360px" aria-label="Carregando a grade"></div>

        <template v-else>
            <p v-if="dados.bloqueio" class="alerta atencao"><Icone nome="calendario"/>Sem reservas neste dia: {{ dados.bloqueio }}.</p>
            <p class="legenda" aria-live="polite">
                <span><strong class="num">{{ totalLivres }}</strong> {{ totalLivres === 1 ? 'horário livre' : 'horários livres' }}</span>
                <template v-if="!lateral">
                    <span class="chave livre">Livre</span>
                    <span class="chave minha">Sua</span>
                    <span class="chave pendente">Aguardando</span>
                    <span class="chave ocupada">Ocupado</span>
                </template>
            </p>

            <Vazio v-if="!dados.laboratorios.length" titulo="Nenhum laboratório cadastrado">
                <p>A coordenação precisa cadastrar os andares e laboratórios para a grade aparecer.</p>
                <router-link class="botao primario" to="/laboratorios">Ir para laboratórios</router-link>
            </Vazio>
            <Vazio v-else-if="!labs.length" titulo="Nada com esses filtros">
                <p>Nenhum laboratório combina com a busca.</p>
                <button type="button" class="botao" @click="busca = ''; andar = ''; software = ''; soLivres = false">Limpar filtros</button>
            </Vazio>

            <!-- tela larga: o quadro -->
            <div v-else-if="!estreito" class="quadro-moldura">
                <table class="quadro" @keydown="setas">
                    <caption class="so-leitor">Laboratórios e períodos de {{ dataLonga(dia) }}. Use as setas para andar pela grade.</caption>
                    <thead>
                        <tr>
                            <th scope="col" class="col-lab">Laboratório</th>
                            <th v-for="p in dados.periodos" :key="p.id" scope="col" :class="{ agora: agora(p) }">
                                <strong>{{ p.codigo }}</strong>
                                <span>{{ p.inicio }}–{{ p.fim }}</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody v-for="a in andares" :key="a.id" :class="a.piso">
                        <tr class="linha-andar"><th :colspan="dados.periodos.length + 1" scope="rowgroup"><span class="bandeira">{{ a.nome }}</span></th></tr>
                        <tr v-for="lab in a.labs" :key="lab.id">
                            <th scope="row" class="col-lab">
                                <button type="button" class="nome-lab" @click="ficha = lab" :aria-label="'Ficha do ' + lab.nome">
                                    <strong>{{ lab.nome }}</strong><Icone nome="info"/>
                                </button>
                                <span class="num"><template v-if="lab.capacidade">{{ lab.capacidade }} lugares · </template><template v-if="lab.computadores">{{ lab.computadores }} PCs</template></span>
                            </th>
                            <td v-for="(p, c) in dados.periodos" :key="p.id" :class="{ agora: agora(p) }">
                                <button type="button" class="celula" :class="celula(lab, p).tipo"
                                        :data-l="linha(lab)" :data-c="c" :aria-label="rotulo(lab, p)"
                                        :aria-pressed="pressionado(celula(lab, p))"
                                        :disabled="celula(lab, p).tipo === 'fechada'"
                                        @click="clicar(lab, p)">
                                    <template v-if="celula(lab, p).oc">
                                        <strong>{{ celula(lab, p).oc.disciplina || celula(lab, p).oc.observacao }}</strong>
                                        <span>{{ celula(lab, p).oc.professor }}</span>
                                    </template>
                                    <span v-else-if="celula(lab, p).tipo === 'fechada'" class="motivo">{{ celula(lab, p).motivo }}</span>
                                    <Icone v-else :nome="celula(lab, p).tipo === 'marcada' ? 'certo' : 'mais'"/>
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <!-- celular: um cartão por laboratório -->
            <div v-else class="lista-salas">
                <section v-for="a in andares" :key="a.id" :class="a.piso">
                    <h2><span class="bandeira">{{ a.nome }}</span></h2>
                    <article v-for="lab in a.labs" :key="lab.id" class="bloco">
                        <button type="button" class="nome-lab" @click="ficha = lab">
                            <strong>{{ lab.nome }}</strong><Icone nome="info"/>
                            <span class="num"><template v-if="lab.capacidade">{{ lab.capacidade }} lugares · </template><template v-if="lab.computadores">{{ lab.computadores }} PCs</template></span>
                        </button>
                        <p v-if="lab.manutencao" class="alerta atencao">Em manutenção: {{ lab.manutencao }}</p>
                        <div class="chips">
                            <button v-for="p in dados.periodos" :key="p.id" type="button" class="celula" :class="celula(lab, p).tipo"
                                    :aria-label="rotulo(lab, p)" :aria-pressed="pressionado(celula(lab, p))"
                                    :disabled="celula(lab, p).tipo === 'fechada'" @click="clicar(lab, p)">
                                <strong>{{ p.codigo }} <Icone v-if="celula(lab, p).tipo === 'marcada'" nome="certo"/></strong>
                                <span v-if="celula(lab, p).oc">{{ celula(lab, p).oc.professor.split(' ')[0] }}</span>
                                <span v-else-if="celula(lab, p).tipo === 'fechada'">fechado</span>
                                <span v-else class="num">{{ p.inicio }}</span>
                            </button>
                        </div>
                    </article>
                </section>
            </div>
        </template>
        </div>
        </div>

        <Bandeja :slots="selecao" @reservar="reservando = true" @limpar="selecao = []"
                 @remover="(k) => selecao = selecao.filter((s) => s.chave !== k)"/>
        <JanelaReservar v-if="reservando && selecao.length" :slots="selecao" :regras="dados.regras"
                        @fechar="reservando = false; carregar()" @feito="concluir"/>
        <JanelaOcupacao v-if="aberta" v-bind="aberta" :encerrado="aberta.periodo.encerrado"
                        @fechar="aberta = null" @mudou="aberta = null; carregar()"/>
        <Janela v-if="ficha" :titulo="ficha.nome" @fechar="ficha = null">
            <Ficha :lab="ficha"/>
            <template #rodape>
                <router-link class="botao primario" :to="'/laboratorios/' + ficha.id">Ver sala e agenda</router-link>
            </template>
        </Janela>
    </div>`,
};
