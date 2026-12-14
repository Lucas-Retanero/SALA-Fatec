// Peças do fluxo de reserva, usadas pela grade do dia e pela semana do laboratório.
import { api, ehAdmin, sessao, atualizarAvisos } from '../api.js';
import { dataCurta, dataLonga, diaSemana, diaSemanaLongo, hoje, somarDias } from '../datas.js';
import { Icone, Janela, Situacao, avisar, avisarErro, confirmar } from './componentes.js';

export const chaveSlot = (idLab, data, idPeriodo) => `${idLab}|${data}|${idPeriodo}`;

/** aria-pressed de uma célula da grade: só as que dá para marcar. */
export const pressionado = (c) => (c.tipo === 'marcada' ? true : c.tipo === 'livre' ? false : null);

/** Marca ou desmarca um horário numa lista reativa. */
export function alternarSlot(lista, lab, data, periodo) {
    const chave = chaveSlot(lab.id, data, periodo.id);
    const i = lista.findIndex((s) => s.chave === chave);
    if (i >= 0) lista.splice(i, 1);
    else {
        lista.push({
            chave, data,
            id_laboratorio: lab.id, laboratorio: lab.nome,
            id_periodo: periodo.id, periodo: periodo.codigo, inicio: periodo.inicio, fim: periodo.fim,
        });
    }
}

/** "3º DSM", "2º ADS", "3º Automação": como a turma é escrita nas reservas. */
export function turmaDe(d) {
    if (!d?.semestre) return '';
    const palavras = d.curso.split(/\s+/).filter((p) => !/^(de|da|do|das|dos|e|em)$/i.test(p));
    return `${d.semestre}º ${palavras.length > 2 ? palavras.map((p) => p[0].toUpperCase()).join('') : palavras[0]}`;
}

const ordenar = (slots) => [...slots].sort((a, b) =>
    a.data.localeCompare(b.data) || a.inicio.localeCompare(b.inicio) || a.laboratorio.localeCompare(b.laboratorio));

export const Bandeja = {
    components: { Icone },
    props: { slots: Array },
    emits: ['reservar', 'limpar', 'remover'],
    computed: {
        ordenados() { return ordenar(this.slots); },
    },
    methods: { dataCurta, diaSemana },
    template: `
        <transition name="bandeja">
            <div v-if="slots.length" class="bandeja" role="region" aria-label="Horários marcados">
                <p class="bandeja-total" aria-live="polite">
                    <strong class="num">{{ slots.length }}</strong>
                    {{ slots.length === 1 ? 'horário marcado' : 'horários marcados' }}
                </p>
                <ul class="bandeja-lista">
                    <li v-for="s in ordenados" :key="s.chave">
                        <button type="button" class="ficha-slot" @click="$emit('remover', s.chave)"
                                :aria-label="'Desmarcar ' + s.laboratorio + ', ' + s.periodo + ', ' + dataCurta(s.data)">
                            <span>{{ s.laboratorio }} · {{ s.periodo }} · {{ diaSemana(s.data) }} {{ dataCurta(s.data) }}</span>
                            <Icone nome="fechar"/>
                        </button>
                    </li>
                </ul>
                <div class="bandeja-acoes">
                    <button type="button" class="botao liso" @click="$emit('limpar')">Limpar</button>
                    <button type="button" class="botao primario" @click="$emit('reservar')">Reservar</button>
                </div>
            </div>
        </transition>`,
};

export const JanelaReservar = {
    components: { Icone, Janela },
    props: { slots: Array, regras: Object },
    emits: ['fechar', 'feito'],
    data() {
        return {
            idDisciplina: '', observacao: '', turmaSugerida: '', idUsuario: '',
            repetir: false, intervalo: 1, repetirAte: this.fimSugerido(),
            disciplinas: [], professores: [],
            previa: null, conferindo: false, pular: false, substituir: false, enviando: false, erro: '',
        };
    },
    computed: {
        ehAdmin,
        ordenados() { return ordenar(this.slots); },
        primeiraData() { return this.ordenados[0]?.data; },
        ultimaData() { return this.ordenados.at(-1)?.data; },
        // As matérias de quem vai dar a aula; sem cadastro, todas.
        minhasDisciplinas() {
            const dono = this.idUsuario ? this.professores.find((u) => u.id === this.idUsuario) : sessao.usuario;
            const dele = dono?.disciplinas ?? [];
            return dele.length ? dele : this.disciplinas;
        },
        porCurso() {
            const grupos = {};
            for (const d of this.minhasDisciplinas) (grupos[d.curso] ||= []).push(d);
            return grupos;
        },
        vaiParaAprovacao() {
            const politica = this.regras?.aprovacao;
            return !this.ehAdmin && (politica === 'sempre' || (politica === 'recorrentes' && this.repetir));
        },
        conflitos() { return this.previa?.filter((o) => !o.disponivel) ?? []; },
        livres() { return this.previa ? this.previa.length - this.conflitos.length : this.slots.length; },
        tomaveis() { return ehAdmin() ? this.conflitos.filter((c) => c.motivo.startsWith('Reservado por ')).length : 0; },
        bloqueado() {
            const resolvidos = this.substituir ? this.tomaveis : 0;
            if (this.enviando || this.conferindo || !(this.livres + resolvidos)) return true;
            return this.conflitos.length > resolvidos && !this.pular;
        },
    },
    watch: {
        idUsuario() { this.idDisciplina = ''; },
        // Preenche a turma sem passar por cima do que a pessoa escreveu.
        idDisciplina(id) {
            if (this.observacao && this.observacao !== this.turmaSugerida) return;
            this.turmaSugerida = turmaDe(this.minhasDisciplinas.find((d) => d.id === id));
            this.observacao = this.turmaSugerida;
        },
        repetir: 'conferir',
        repetirAte: 'conferir',
        intervalo: 'conferir',
    },
    async created() {
        try {
            const [disciplinas, usuarios] = await Promise.all([
                api('GET', '/disciplinas'),
                this.ehAdmin ? api('GET', '/usuarios') : [],
            ]);
            this.disciplinas = disciplinas;
            this.professores = usuarios.filter((u) => u.ativo && u.id !== sessao.usuario.id);
            const minhas = sessao.usuario.disciplinas ?? [];
            if (minhas.length === 1) this.idDisciplina = minhas[0].id;
        } catch (e) {
            this.erro = e.message;
        }
    },
    methods: {
        dataCurta, dataLonga, diaSemanaLongo,
        fimSugerido() {
            const ultima = this.slots.map((s) => s.data).sort().at(-1) || hoje();
            const fim = this.regras?.fim_semestre;
            return fim && fim > ultima ? fim : somarDias(ultima, 7 * 11);
        },
        corpo() {
            return {
                slots: this.slots.map(({ id_laboratorio, data, id_periodo }) => ({ id_laboratorio, data, id_periodo })),
                repetir_ate: this.repetir ? this.repetirAte : null,
                intervalo: this.intervalo,
            };
        },
        async conferir() {
            this.previa = null;
            this.pular = false;
            this.substituir = false;
            this.erro = '';
            if (!this.repetir || !this.repetirAte || this.repetirAte < this.ultimaData) return;
            const pedido = JSON.stringify(this.corpo());
            this.conferindo = true;
            try {
                const r = await api('POST', '/reservas/previa', this.corpo());
                if (pedido === JSON.stringify(this.corpo())) this.previa = r.ocorrencias;
            } catch (e) {
                this.erro = e.message;
            } finally {
                this.conferindo = false;
            }
        },
        async enviar() {
            this.erro = '';
            if (!this.idDisciplina && !this.observacao.trim()) {
                this.erro = 'Escolha a disciplina ou escreva uma observação.';
                return;
            }
            this.enviando = true;
            try {
                const r = await api('POST', '/reservas', {
                    ...this.corpo(),
                    id_disciplina: this.idDisciplina || null,
                    observacao: this.observacao,
                    pular_conflitos: this.pular,
                    substituir: this.substituir,
                    id_usuario: this.idUsuario || null,
                });
                const n = r.ids.length;
                avisar(r.status === 'pendente'
                    ? `Pedido enviado à coordenação (${n} ${n === 1 ? 'data' : 'datas'}). Você será avisado.`
                    : `Reserva confirmada (${n} ${n === 1 ? 'horário' : 'horários'}).`);
                atualizarAvisos();
                this.$emit('feito');
            } catch (e) {
                if (e.dados.ocorrencias) this.previa = e.dados.ocorrencias;
                this.erro = e.message;
            } finally {
                this.enviando = false;
            }
        },
    },
    template: `
        <Janela titulo="Confirmar reserva" @fechar="$emit('fechar')">
            <form id="reservar" class="formulario" @submit.prevent="enviar">
                <ul class="resumo-slots">
                    <li v-for="s in ordenados" :key="s.chave">
                        <strong>{{ s.laboratorio }}</strong>
                        <span>{{ dataLonga(s.data) }}</span>
                        <span class="num">{{ s.periodo }}, {{ s.inicio }} às {{ s.fim }}</span>
                    </li>
                </ul>

                <div class="campo">
                    <label for="r-disciplina">Disciplina</label>
                    <select id="r-disciplina" class="entrada" v-model="idDisciplina">
                        <option value="">Outra atividade (descreva abaixo)</option>
                        <optgroup v-for="(lista, curso) in porCurso" :key="curso" :label="curso">
                            <option v-for="d in lista" :key="d.id" :value="d.id">{{ d.nome }}</option>
                        </optgroup>
                    </select>
                </div>
                <div class="campo">
                    <label for="r-obs">Turma ou observação</label>
                    <input id="r-obs" class="entrada" v-model="observacao" maxlength="160" placeholder="Ex.: 3º DSM, aula prática">
                </div>
                <div v-if="ehAdmin" class="campo">
                    <label for="r-prof">Reservar para</label>
                    <select id="r-prof" class="entrada" v-model="idUsuario">
                        <option value="">Eu mesmo</option>
                        <option v-for="u in professores" :key="u.id" :value="u.id">{{ u.nome }}</option>
                    </select>
                </div>

                <label class="marcar">
                    <input type="checkbox" v-model="repetir">
                    <span>Repetir <span class="dica">no mesmo dia e período</span></span>
                </label>
                <div v-if="repetir" class="campo"><label for="r-int">De quanto em quanto tempo</label>
                    <select id="r-int" class="entrada" v-model.number="intervalo"><option :value="1">Toda semana</option><option :value="2">A cada 2 semanas</option></select></div>
                <div v-if="repetir" class="campo">
                    <label for="r-ate">Repetir até</label>
                    <input id="r-ate" type="date" class="entrada" v-model="repetirAte" :min="ultimaData" required>
                </div>

                <p v-if="conferindo" class="alerta neutro">Conferindo as datas…</p>
                <div v-else-if="previa" class="previa">
                    <p><strong class="num">{{ livres }}</strong> de <span class="num">{{ previa.length }}</span> datas livres.</p>
                    <template v-if="conflitos.length">
                        <ul class="conflitos">
                            <li v-for="(c, i) in conflitos" :key="i">
                                <span class="num">{{ dataCurta(c.data) }} · {{ c.periodo }} · {{ c.laboratorio }}</span>
                                <span>{{ c.motivo }}</span>
                            </li>
                        </ul>
                        <label v-if="tomaveis" class="marcar">
                            <input type="checkbox" v-model="substituir">
                            <span>Substituir as reservas que já existem (os professores são avisados)</span>
                        </label>
                        <label v-if="livres" class="marcar">
                            <input type="checkbox" v-model="pular">
                            <span>Reservar só as datas livres</span>
                        </label>
                    </template>
                </div>

                <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}</p>
                <p class="alerta" :class="vaiParaAprovacao ? 'atencao' : 'neutro'">
                    <Icone :nome="vaiParaAprovacao ? 'relogio' : 'info'"/>
                    {{ vaiParaAprovacao
                        ? 'Vai para aprovação da coordenação. O horário fica guardado até a resposta.'
                        : 'A reserva é confirmada na hora.' }}
                </p>
            </form>
            <template #rodape>
                <button type="button" class="botao" @click="$emit('fechar')">Voltar</button>
                <button class="botao primario" form="reservar" :disabled="bloqueado">
                    <span v-if="enviando" class="girando"></span>
                    {{ vaiParaAprovacao ? 'Enviar pedido' : 'Confirmar reserva' }}
                </button>
            </template>
        </Janela>`,
};

/** Muda sala, data, horário ou descrição de uma reserva que ainda não passou. */
export const JanelaEditar = {
    components: { Icone, Janela },
    props: { reserva: Object, temSerie: Boolean },
    emits: ['fechar', 'salvo'],
    data() {
        const r = this.reserva;
        return {
            f: {
                id_laboratorio: r.id_laboratorio, data: r.data, id_periodo: r.id_periodo,
                id_disciplina: r.id_disciplina || '', observacao: r.observacao,
            },
            labs: [], periodos: [], disciplinas: [], bloqueio: '', erro: '', enviando: false, serie: false,
        };
    },
    computed: {
        hoje,
        porCurso() {
            const dono = sessao.usuario.id === this.reserva.id_usuario ? sessao.usuario.disciplinas ?? [] : [];
            const grupos = {};
            for (const d of dono.length ? dono : this.disciplinas) (grupos[d.curso] ||= []).push(d);
            return grupos;
        },
    },
    watch: { 'f.data': 'carregar' },
    async created() {
        this.carregar();
        try {
            this.disciplinas = await api('GET', '/disciplinas');
        } catch (e) {
            this.erro = e.message;
        }
    },
    methods: {
        async carregar() {
            if (!this.f.data) return;
            try {
                const g = await api('GET', `/grade?data=${this.f.data}`);
                this.labs = g.laboratorios.filter((l) => !l.restrita || l.id === this.reserva.id_laboratorio);
                this.periodos = g.periodos;
                this.bloqueio = g.bloqueio || '';
                if (!g.periodos.some((p) => p.id === this.f.id_periodo)) this.f.id_periodo = '';
            } catch (e) {
                this.erro = e.message;
            }
        },
        async salvar() {
            this.erro = '';
            this.enviando = true;
            try {
                const r = await api('PUT', `/reservas/${this.reserva.id}`, { ...this.f, id_disciplina: this.f.id_disciplina || null, serie_futuras: this.serie });
                avisar(r.status === 'pendente' ? 'Alteração enviada para aprovação.' : 'Reserva atualizada.');
                atualizarAvisos();
                this.$emit('salvo');
            } catch (e) {
                this.erro = e.message;
            } finally {
                this.enviando = false;
            }
        },
    },
    template: `
        <Janela titulo="Editar reserva" @fechar="$emit('fechar')">
            <form id="editar-reserva" class="formulario" @submit.prevent="salvar">
                <div class="colunas-2">
                    <div class="campo"><label for="e-data">Data</label>
                        <input id="e-data" type="date" class="entrada" v-model="f.data" :min="hoje" required></div>
                    <div class="campo"><label for="e-periodo">Horário</label>
                        <select id="e-periodo" class="entrada" v-model="f.id_periodo" required>
                            <option value="" disabled>Escolha</option>
                            <option v-for="p in periodos" :key="p.id" :value="p.id">{{ p.codigo }}, {{ p.inicio }} às {{ p.fim }}</option>
                        </select></div>
                </div>
                <p v-if="bloqueio" class="alerta atencao"><Icone nome="calendario"/>Sem reservas neste dia: {{ bloqueio }}.</p>
                <div class="campo"><label for="e-sala">Sala</label>
                    <select id="e-sala" class="entrada" v-model="f.id_laboratorio" required>
                        <option v-for="l in labs" :key="l.id" :value="l.id">{{ l.nome }}, {{ l.andar }}</option>
                    </select></div>
                <div class="campo"><label for="e-disc">Disciplina</label>
                    <select id="e-disc" class="entrada" v-model="f.id_disciplina">
                        <option value="">Outra atividade (descreva abaixo)</option>
                        <optgroup v-for="(lista, curso) in porCurso" :key="curso" :label="curso">
                            <option v-for="d in lista" :key="d.id" :value="d.id">{{ d.nome }}</option>
                        </optgroup>
                    </select></div>
                <div class="campo"><label for="e-obs">Turma ou observação</label>
                    <input id="e-obs" class="entrada" v-model="f.observacao" maxlength="160"></div>
                <label v-if="temSerie" class="marcar"><input type="checkbox" v-model="serie"><span>Aplicar também às próximas datas desta série</span></label>
                <p class="dica">{{ serie ? 'Sala, horário e descrição mudam em todas. A data de cada uma fica.' : 'Vale só para esta data.' }}</p>
                <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}</p>
            </form>
            <template #rodape>
                <button type="button" class="botao" @click="$emit('fechar')">Voltar</button>
                <button class="botao primario" form="editar-reserva" :disabled="enviando">Salvar</button>
            </template>
        </Janela>`,
};

/** Detalhes de um horário ocupado. */
export const JanelaOcupacao = {
    props: { ocupacao: Object, laboratorio: Object, periodo: Object, encerrado: Boolean },
    emits: ['fechar', 'mudou'],
    components: { Janela, Situacao, JanelaEditar },
    data: () => ({ futuras: false, enviando: false, editando: false }),
    computed: {
        podeCancelar() { return !this.encerrado && (this.ocupacao.minha || ehAdmin()); },
        analisar() { return ehAdmin() && this.ocupacao.status === 'pendente'; },
    },
    methods: {
        dataLonga,
        async cancelar() {
            const resposta = await confirmar({
                titulo: this.futuras ? 'Cancelar esta e as próximas?' : 'Cancelar reserva?',
                mensagem: (this.futuras ? 'Esta data e as próximas da série ficam livres.' : 'O horário fica livre para outras pessoas.')
                    + ' Para desfazer, é preciso reservar de novo.',
                acao: 'Cancelar reserva',
                campo: this.ocupacao.minha ? '' : 'Motivo (o professor será avisado)',
            });
            if (!resposta) return;
            this.enviando = true;
            try {
                const r = await api('POST', '/reservas/cancelar', { ids: [this.ocupacao.id], serie_futuras: this.futuras, motivo: resposta.texto });
                avisar(r.total === 1 ? 'Reserva cancelada.' : `${r.total} reservas canceladas.`);
                this.$emit('mudou');
            } catch (e) {
                avisarErro(e);
            } finally {
                this.enviando = false;
            }
        },
    },
    template: `
        <JanelaEditar v-if="editando" :reserva="ocupacao" @fechar="editando = false" @salvo="$emit('mudou')"/>
        <Janela v-else :titulo="laboratorio.nome" @fechar="$emit('fechar')">
            <div class="formulario">
                <p><Situacao :status="ocupacao.status"/></p>
                <dl class="dados">
                    <dt>Quando</dt><dd>{{ dataLonga(ocupacao.data) }}<br><span class="num">{{ periodo.codigo }}, {{ periodo.inicio }} às {{ periodo.fim }}</span></dd>
                    <dt>Professor</dt><dd>{{ ocupacao.professor }}<template v-if="ocupacao.ramal">, ramal {{ ocupacao.ramal }}</template></dd>
                    <template v-if="ocupacao.semanas > 1"><dt>Repete</dt><dd>Série com {{ ocupacao.semanas }} datas</dd></template>
                    <template v-if="ocupacao.disciplina"><dt>Disciplina</dt><dd>{{ ocupacao.disciplina }}</dd></template>
                    <template v-if="ocupacao.observacao"><dt>Observação</dt><dd>{{ ocupacao.observacao }}</dd></template>
                </dl>
                <label v-if="podeCancelar" class="marcar">
                    <input type="checkbox" v-model="futuras">
                    <span>Cancelar também as próximas datas desta série</span>
                </label>
            </div>
            <template #rodape>
                <button v-if="podeCancelar" type="button" class="botao perigo" :disabled="enviando" @click="cancelar">
                    {{ futuras ? 'Cancelar esta e as próximas' : 'Cancelar reserva' }}
                </button>
                <button v-if="podeCancelar" type="button" class="botao" @click="editando = true">Editar</button>
                <router-link v-if="analisar" class="botao primario" to="/aprovacoes">Analisar pedido</router-link>
                <button v-else type="button" class="botao" @click="$emit('fechar')">Fechar</button>
            </template>
        </Janela>`,
};

export const PROJECAO = { projetor: 'Projetor', tv: 'TV', ambos: 'Projetor e TV', nenhum: 'Sem projeção' };
export const LOUSA = { branca: 'Lousa branca', giz: 'Lousa de giz', digital: 'Lousa digital', nenhuma: 'Sem lousa' };

/** A ficha completa da sala, em pares "campo: valor". As linhas "Nome: valor" de outras informações entram junto. */
export function dadosDaSala(lab) {
    const extras = (lab.extras || '').split('\n').map((l) => l.trim()).filter(Boolean)
        .map((l) => { const m = l.match(/^([^:]{1,40}):\s*(.+)$/); return m ? [m[1], m[2]] : ['Observação', l]; });
    return [
        ['Espelhamento por', PROJECAO[lab.projecao]],
        ['Lousa', LOUSA[lab.lousa]],
        ['Tipo de ambiente', lab.tipo],
        ['Localização', lab.localizacao],
        ['Responsável', lab.responsavel],
        ['Onde pegar a chave', lab.chave],
        ['Restrições de uso', lab.restricoes],
        ...extras,
    ].filter(([, v]) => v);
}

/** Ficha do laboratório: o que o professor precisa saber para escolher. */
export const Ficha = {
    components: { Icone },
    props: { lab: Object },
    methods: { dadosDaSala },
    template: `
        <div class="ficha">
            <p v-if="lab.manutencao" class="alerta atencao"><Icone nome="alerta"/>Em manutenção: {{ lab.manutencao }}</p>
            <ul class="ficha-numeros">
                <li v-if="lab.capacidade"><Icone nome="pessoa"/><span><strong class="num">{{ lab.capacidade }}</strong> lugares</span></li>
                <li><Icone nome="monitor"/><span><strong class="num">{{ lab.computadores }}</strong> computadores</span></li>
            </ul>
            <dl class="dados-sala"><template v-for="([nome, valor], i) in dadosDaSala(lab)" :key="i"><dt>{{ nome }}</dt><dd>{{ valor }}</dd></template></dl>
            <p v-if="lab.descricao">{{ lab.descricao }}</p>
            <div v-if="lab.softwares.length">
                <h3>Softwares</h3>
                <ul class="marcadores"><li v-for="s in lab.softwares" :key="s.id">{{ s.nome }}</li></ul>
            </div>
            <div v-if="lab.equipamentos.length">
                <h3>Equipamentos</h3>
                <ul class="marcadores">
                    <li v-for="e in lab.equipamentos" :key="e.id"><span class="num">{{ e.quantidade }}×</span> {{ e.nome }}</li>
                </ul>
            </div>
        </div>`,
};
