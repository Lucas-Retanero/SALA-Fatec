// "Minhas reservas" e a caixa de aprovações da coordenação.
import { api, ehAdmin, atualizarAvisos } from '../api.js';
import { dataCurta, dataCompleta, dataLonga, diaSemanaLongo, hoje } from '../datas.js';
import { Icone, Vazio, Situacao, avisar, avisarErro, confirmar } from '../ui/componentes.js';
import { classePiso } from '../ui/sala.js';
import { JanelaEditar } from '../ui/reserva.js';

export const Reservas = {
    components: { Icone, Vazio, Situacao, JanelaEditar },
    data: () => ({ editando: null, aba: 'proximas', escopo: 'minhas', lista: null, erro: '', marcadas: [], futuras: false, professor: '', resumo: null }),
    computed: {
        ehAdmin,
        professores() { return [...new Set((this.lista ?? []).map((r) => r.professor))].sort(); },
        visiveis() {
            const todas = this.lista ?? [];
            const filtradas = todas.filter((r) => (this.aba === 'proximas'
                ? !r.encerrada && ['aprovada', 'pendente'].includes(r.status)
                : r.encerrada || ['cancelada', 'negada'].includes(r.status))
                && (!this.professor || r.professor === this.professor));
            return filtradas.sort((a, b) => (this.aba === 'proximas' ? 1 : -1) * a.data.localeCompare(b.data) || a.inicio.localeCompare(b.inicio));
        },
        porData() {
            const grupos = new Map();
            for (const r of this.visiveis) {
                if (!grupos.has(r.data)) grupos.set(r.data, []);
                grupos.get(r.data).push(r);
            }
            return [...grupos];
        },
    },
    watch: {
        aba() { this.marcadas = []; this.carregar(); },
        escopo() { this.marcadas = []; this.professor = ''; this.carregar(); },
        professor() { this.marcadas = []; },
        marcadas(lista) { if (!lista.length) this.futuras = false; },
    },
    created() {
        // A coordenação cuida da agenda toda; "?minhas=1" abre só as próprias.
        if (ehAdmin() && !this.$route.query.minhas) this.escopo = 'todas';
        else this.carregar();
    },
    methods: {
        classePiso,
        dataLonga,
        async carregar() {
            api('GET', '/reservas/resumo').then((r) => { this.resumo = r; }).catch(() => {}); // só um complemento
            this.erro = '';
            const escopo = this.escopo === 'todas' ? '&escopo=todas' : '';
            const janela = this.aba === 'proximas' ? `de=${hoje()}` : `ate=${hoje()}`;
            const pedido = `${janela}${escopo}`;
            this.pedido = pedido;
            try {
                let lista = await api('GET', `/reservas?${pedido}`);
                // Canceladas de datas futuras também entram no histórico.
                if (this.aba === 'historico') {
                    const futuras = await api('GET', `/reservas?de=${hoje()}${escopo}`);
                    const vistas = new Set(lista.map((r) => r.id));
                    lista = lista.concat(futuras.filter((r) => !vistas.has(r.id)));
                }
                if (this.pedido === pedido) this.lista = lista;
            } catch (e) {
                this.erro = e.message;
            }
        },
        marcarTodas(e) {
            this.marcadas = e.target.checked ? this.visiveis.map((r) => r.id) : [];
        },
        async cancelar(ids, futuras = false) {
            const n = ids.length;
            const resposta = await confirmar({
                titulo: n === 1 ? 'Cancelar reserva?' : `Cancelar ${n} reservas?`,
                mensagem: (futuras ? 'As próximas datas das mesmas séries também serão canceladas.' : 'O horário fica livre para outras pessoas.')
                    + ' Para desfazer, é preciso reservar de novo.',
                acao: 'Cancelar reserva',
                campo: this.escopo === 'todas' ? 'Motivo (o professor será avisado)' : '',
            });
            if (!resposta) return;
            try {
                const r = await api('POST', '/reservas/cancelar', { ids, serie_futuras: futuras, motivo: resposta.texto });
                avisar(r.total === 1 ? 'Reserva cancelada.' : `${r.total} reservas canceladas.`);
                this.marcadas = [];
                this.futuras = false;
                atualizarAvisos();
                this.carregar();
            } catch (e) {
                avisarErro(e);
            }
        },
    },
    template: `
    <div class="pagina">
        <div class="titulo-pagina">
            <h1>{{ escopo === 'todas' ? 'Todas as reservas' : 'Minhas reservas' }}</h1>
            <router-link class="botao primario" to="/reservar"><Icone nome="mais"/>Nova reserva</router-link>
        </div>
        <p v-if="resumo && escopo !== 'todas'" class="resumo-reservas">
            <span><strong class="num">{{ resumo.ativas }}</strong> ativas<template v-if="resumo.limite"> de {{ resumo.limite }} permitidas</template></span>
            <span v-if="resumo.semestre !== null"><strong class="num">{{ resumo.semestre }}</strong> neste semestre</span>
            <span><strong class="num">{{ resumo.total }}</strong> no total</span>
        </p>
        <div class="filtros">
            <div class="alternar" role="group" aria-label="Período">
                <button type="button" :aria-pressed="aba === 'proximas'" @click="aba = 'proximas'">Próximas</button>
                <button type="button" :aria-pressed="aba === 'historico'" @click="aba = 'historico'">Histórico</button>
            </div>
            <div v-if="ehAdmin" class="alternar" role="group" aria-label="De quem">
                <button type="button" :aria-pressed="escopo === 'minhas'" @click="escopo = 'minhas'">Minhas</button>
                <button type="button" :aria-pressed="escopo === 'todas'" @click="escopo = 'todas'">De todos</button>
            </div>
            <select v-if="escopo === 'todas'" class="entrada" v-model="professor" aria-label="Professor">
                <option value="">Todos os professores</option>
                <option v-for="p in professores" :key="p">{{ p }}</option>
            </select>
        </div>

        <p v-if="erro" class="alerta erro">{{ erro }}</p>
        <div v-else-if="!lista" class="esqueleto" style="height: 240px"></div>
        <Vazio v-else-if="!visiveis.length" :titulo="aba === 'proximas' ? 'Nenhuma reserva marcada' : 'Histórico vazio'">
            <p v-if="aba === 'proximas'">Escolha os horários livres no calendário e eles aparecem aqui.</p>
            <router-link v-if="aba === 'proximas'" class="botao primario" to="/reservar">Reservar um laboratório</router-link>
        </Vazio>
        <div v-else class="secao">
            <div v-if="aba === 'proximas'" class="barra-lote">
                <label class="marcar">
                    <input type="checkbox" :checked="marcadas.length === visiveis.length" @change="marcarTodas">
                    <span>{{ marcadas.length ? marcadas.length + ' selecionada(s)' : 'Selecionar todas' }}</span>
                </label>
                <template v-if="marcadas.length">
                    <label class="marcar"><input type="checkbox" v-model="futuras"><span>Incluir próximas da série</span></label>
                    <button type="button" class="botao perigo pequeno" @click="cancelar(marcadas, futuras)">Cancelar selecionadas</button>
                </template>
            </div>
            <section v-for="[data, itens] in porData" :key="data" class="dia-reservas">
                <h2>{{ dataLonga(data) }}</h2>
                <ul>
                    <li v-for="r in itens" :key="r.id" class="bloco linha-reserva" :class="classePiso(r)">
                        <input v-if="aba === 'proximas'" type="checkbox" :value="r.id" v-model="marcadas"
                               :aria-label="'Selecionar ' + r.laboratorio + ', ' + r.periodo">
                        <span class="quando num"><strong>{{ r.periodo }}</strong>{{ r.inicio }}–{{ r.fim }}</span>
                        <span class="o-que">
                            <span class="sala-nome"><strong>{{ r.laboratorio }}</strong><span class="andar-tag">{{ r.andar }}</span></span>
                            <span>{{ [r.disciplina, r.observacao].filter(Boolean).join(' · ') }}</span>
                            <span v-if="escopo === 'todas'">{{ r.professor }}</span>
                            <span v-if="r.chave && aba === 'proximas'" class="chave-linha"><Icone nome="chave"/>Chave: {{ r.chave }}</span>
                            <span v-if="r.motivo" class="motivo">Motivo: {{ r.motivo }}</span>
                        </span>
                        <Situacao :status="r.status"/>
                        <span v-if="aba === 'proximas'" class="acoes">
                            <button type="button" class="botao pequeno liso icone-so" title="Editar" :aria-label="'Editar ' + r.laboratorio + ', ' + r.periodo" @click="editando = r"><Icone nome="editar"/></button>
                            <button type="button" class="botao pequeno liso perigo" @click="cancelar([r.id])">Cancelar</button>
                        </span>
                    </li>
                </ul>
            </section>
        </div>
        <JanelaEditar v-if="editando" :reserva="editando" :tem-serie="lista.some((x) => x.serie === editando.serie && x.data > editando.data)" @fechar="editando = null" @salvo="editando = null; carregar()"/>
    </div>`,
};

/** Uma série de pedidos por linha, com aprovar e negar ali mesmo. */
export const FilaPedidos = {
    components: { Icone },
    props: { pedidos: Array, limite: { type: Number, default: 0 } },
    emits: ['mudou'],
    data: () => ({ ocupado: false }),
    computed: {
        series() {
            const s = new Map();
            for (const r of this.pedidos) {
                const chave = `${r.serie}|${r.id_laboratorio}|${r.id_periodo}`;
                if (!s.has(chave)) s.set(chave, { ...r, chave, datas: [], ids: [] });
                s.get(chave).datas.push(r.data);
                s.get(chave).ids.push(r.id);
            }
            return [...s.values()];
        },
        visiveis() { return this.limite ? this.series.slice(0, this.limite) : this.series; },
    },
    methods: {
        dataCurta, dataCompleta, diaSemanaLongo,
        feitoEm: (t) => dataCurta(t.slice(0, 10)),
        async agir(acao) {
            this.ocupado = true;
            try {
                await acao();
            } catch (e) {
                avisarErro(e);
            } finally {
                atualizarAvisos();
                this.ocupado = false;
                this.$emit('mudou');
            }
        },
        aprovar(s) {
            return this.agir(async () => {
                await api('POST', '/reservas/decidir', { ids: s.ids, decisao: 'aprovar' });
                avisar(`Pedido de ${s.professor} aprovado.`);
            });
        },
        async aprovarTodos() {
            const n = this.series.length;
            if (!await confirmar({
                titulo: `Aprovar os ${n} pedidos?`, acao: 'Aprovar todos',
                mensagem: 'Os horários já estão guardados, sem conflito entre eles. Cada professor será avisado.',
            })) return;
            this.agir(async () => {
                await api('POST', '/reservas/decidir', { ids: this.series.flatMap((s) => s.ids), decisao: 'aprovar' });
                avisar(`${n} pedidos aprovados.`);
            });
        },
        async negar(s) {
            const r = await confirmar({
                titulo: 'Negar pedido', mensagem: `${s.professor} será avisado e os horários voltam a ficar livres.`,
                acao: 'Negar pedido', campo: 'Motivo (opcional)',
            });
            if (!r) return;
            this.agir(async () => {
                await api('POST', '/reservas/decidir', { ids: s.ids, decisao: 'negar', motivo: r.texto });
                avisar('Pedido negado.');
            });
        },
    },
    template: `
        <section v-if="series.length" class="bloco">
            <header v-if="series.length > 1 && !limite" class="bloco-cabeca">
                <h2>{{ series.length }} pedidos de reserva</h2>
                <button type="button" class="botao pequeno" :disabled="ocupado" @click="aprovarTodos"><Icone nome="certo"/>Aprovar todos</button>
            </header>
            <ul>
                <li v-for="s in visiveis" :key="s.chave" class="pedido">
                    <div>
                        <h3>{{ s.professor }}</h3>
                        <p><strong>{{ s.laboratorio }}</strong>, {{ s.periodo }} ({{ s.inicio }}–{{ s.fim }}), {{ diaSemanaLongo(s.data) }}</p>
                        <p>{{ [s.disciplina, s.observacao].filter(Boolean).join(' · ') }}</p>
                        <details>
                            <summary class="num">{{ s.datas.length }} {{ s.datas.length === 1 ? 'data' : 'datas' }}:
                                {{ dataCompleta(s.datas[0]) }}<template v-if="s.datas.length > 1"> a {{ dataCompleta(s.datas.at(-1)) }}</template></summary>
                            <ul class="marcadores"><li v-for="d in s.datas" :key="d" class="num">{{ dataCurta(d) }}</li></ul>
                        </details>
                        <small class="dica num">Pedido feito em {{ feitoEm(s.criado_em) }}</small>
                    </div>
                    <div class="pedido-acoes">
                        <button type="button" class="botao primario" :disabled="ocupado" @click="aprovar(s)"><Icone nome="certo"/>Aprovar</button>
                        <button type="button" class="botao perigo" :disabled="ocupado" @click="negar(s)">Negar</button>
                    </div>
                </li>
            </ul>
        </section>`,
};

export const Aprovacoes = {
    components: { Icone, Vazio, FilaPedidos },
    data: () => ({ pedidos: null, acessos: [], erro: '', temporaria: null, ocupado: false }),
    created() { this.carregar(); },
    methods: {
        async carregar() {
            try {
                [this.pedidos, this.acessos] = await Promise.all([
                    api('GET', `/reservas?escopo=todas&status=pendente&de=${hoje()}`),
                    api('GET', '/solicitacoes'),
                ]);
            } catch (e) {
                this.erro = e.message;
            }
        },
        async agir(acao) {
            this.ocupado = true;
            try {
                await acao();
                atualizarAvisos();
                await this.carregar();
            } catch (e) {
                avisarErro(e);
                await this.carregar();
            } finally {
                this.ocupado = false;
            }
        },
        liberar(a) {
            return this.agir(async () => {
                const r = await api('POST', `/solicitacoes/${a.id}/aprovar`, {});
                if (r.email_enviado) avisar(`Acesso criado. Convite enviado para ${r.email}.`);
                else this.temporaria = r;
            });
        },
        async recusar(a) {
            if (!await confirmar({ titulo: 'Recusar acesso', mensagem: `Recusar o pedido de ${a.nome}?`, acao: 'Recusar' })) return;
            this.agir(async () => {
                await api('POST', `/solicitacoes/${a.id}/recusar`, {});
                avisar('Pedido recusado.');
            });
        },
        async copiar() {
            await navigator.clipboard.writeText(this.temporaria.senha_temporaria);
            avisar('Senha copiada.');
        },
    },
    template: `
    <div class="pagina">
        <div class="titulo-pagina"><h1>Aprovações</h1></div>
        <p v-if="erro" class="alerta erro">{{ erro }}</p>
        <div v-else-if="!pedidos" class="esqueleto" style="height: 200px"></div>
        <template v-else>
            <div v-if="temporaria" class="alerta ok" role="status">
                <Icone nome="chave"/>
                <span>Acesso criado para {{ temporaria.nome }} ({{ temporaria.email }}).
                    Senha temporária: <strong class="senha">{{ temporaria.senha_temporaria }}</strong>.
                    Entregue ao professor: ela não aparece de novo.</span>
                <button type="button" class="botao pequeno" @click="copiar"><Icone nome="copiar"/>Copiar</button>
            </div>

            <FilaPedidos :pedidos="pedidos" @mudou="carregar"/>

            <section v-if="acessos.length" class="bloco">
                <h2 class="bloco-titulo">Pedidos de acesso</h2>
                <ul>
                    <li v-for="a in acessos" :key="a.id" class="pedido">
                        <div>
                            <h3>{{ a.nome }}</h3>
                            <p>{{ a.email }}</p>
                            <p v-if="a.mensagem">{{ a.mensagem }}</p>
                        </div>
                        <div class="pedido-acoes">
                            <button type="button" class="botao primario" :disabled="ocupado" @click="liberar(a)">Criar acesso</button>
                            <button type="button" class="botao perigo" :disabled="ocupado" @click="recusar(a)">Recusar</button>
                        </div>
                    </li>
                </ul>
            </section>

            <div v-if="!pedidos.length && !acessos.length" class="bloco">
                <Vazio titulo="Tudo em dia"><p>Nenhum pedido esperando resposta.</p></Vazio>
            </div>
        </template>
    </div>`,
};
