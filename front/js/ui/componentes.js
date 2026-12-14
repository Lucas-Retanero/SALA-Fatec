// Componentes usados em várias telas.
const { h, reactive } = Vue;

// Ícones desenhados em 24x24, mesmo traço.
const TRACOS = {
    grade: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14M15 5v14',
    lista: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
    predio: 'M5 21V5l9-2v18M14 8h5v13M3 21h18M8.5 8h2M8.5 12h2M8.5 16h2',
    caixa: 'M4 13l2.5-8h11L20 13v6H4zM4 13h5l1 2.5h4l1-2.5h5',
    ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
    sino: 'M6 16v-5a6 6 0 0112 0v5l1.5 2h-15zM10 21h4',
    olho: 'M2.5 12s3.5-6 9.500-6 9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6zM12 15a3 3 0 100-6 3 3 0 000 6z',
    olhoFechado: 'M2.500 12s3.500-6 9.500-6 9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6zM12 15a3 3 0 100-6 3 3 0 000 6zM4 4l16 16',
    pessoa: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20c1.2-3.6 4-5 7.500-5s6.300 1.400 7.500 5',
    sair: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
    mais: 'M12 5v14M5 12h14',
    certo: 'M5 12.5l4.500 4.500L19 7',
    fechar: 'M6 6l12 12M18 6L6 18',
    esquerda: 'M14.500 6l-6 6 6 6',
    direita: 'M9.500 6l6 6-6 6',
    busca: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4.500 4.500',
    editar: 'M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4',
    lixo: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5',
    chave: 'M8.500 19a4.500 4.500 0 100-9 4.500 4.500 0 000 9zM11.700 11.300L20 3M16 7l3 3',
    baixar: 'M12 4v11M7.500 11l4.500 4.500L16.500 11M5 20h14',
    monitor: 'M3 5h18v11H3zM9 20h6M12 16v4',
    projetor: 'M3 8h18v9H3zM8 15a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM14 11h4M6 17v2M18 17v2',
    info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 7.800h.01',
    alerta: 'M12 4l9 16H3zM12 10v4.500M12 17.300h.01',
    relogio: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3.500 2',
    calendario: 'M4 6h16v15H4zM4 10h16M8 3v5M16 3v5',
    copiar: 'M9 9h11v11H9zM5 15H4V4h11v1',
    casa: 'M4 11l8-7 8 7M6 9.500V20h12V9.500M10 20v-6h4v6',
    ajuda: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.500 9.500a2.500 2.500 0 113.500 2.300c-.7.400-1 .9-1 1.700M12 17h.01',
    porta: 'M6 21V4h12v17M3 21h18M14.500 12.500h.01',
    pino: 'M12 21s7-6.200 7-11.500a7 7 0 00-14 0C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 100-5 2.500 2.500 0 000 5z',
};

export const Icone = {
    props: { nome: String },
    render() {
        return h('svg', {
            class: 'icone', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
            'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
        }, [h('path', { d: TRACOS[this.nome] })]);
    },
};

// Janela modal sobre <dialog>: foco preso e Esc já vêm do navegador.
export const Janela = {
    components: { Icone },
    props: { titulo: String },
    emits: ['fechar'],
    mounted() {
        this.anterior = document.activeElement;
        this.$el.showModal();
    },
    beforeUnmount() {
        this.$el.close();
        this.anterior?.focus?.();
    },
    methods: {
        fundo(e) {
            if (e.target === this.$el) this.$emit('fechar');
        },
    },
    template: `
        <dialog class="janela" :aria-label="titulo" @cancel.prevent="$emit('fechar')" @mousedown="fundo">
            <header>
                <h2>{{ titulo }}</h2>
                <button type="button" class="botao liso icone-so" aria-label="Fechar" @click="$emit('fechar')"><Icone nome="fechar"/></button>
            </header>
            <div class="janela-corpo"><slot/></div>
            <footer v-if="$slots.rodape"><slot name="rodape"/></footer>
        </dialog>`,
};

// ---------- avisos rápidos ----------
const torradas = reactive([]);
let proxima = 1;

export function avisar(texto, tipo = 'ok') {
    const id = proxima++;
    torradas.push({ id, texto, tipo });
    setTimeout(() => dispensar(id), tipo === 'erro' ? 8000 : 5000);
}
export const avisarErro = (e) => avisar(e.message, 'erro');

function dispensar(id) {
    const i = torradas.findIndex((t) => t.id === id);
    if (i >= 0) torradas.splice(i, 1);
}

export const Torradas = {
    components: { Icone },
    data: () => ({ torradas }),
    watch: {
        'torradas.length'() {
            // Reabrir o popover o coloca acima de uma janela aberta depois dele.
            this.$nextTick(() => {
                const el = this.$el;
                if (!el.showPopover) return;
                if (el.matches(':popover-open')) el.hidePopover();
                if (this.torradas.length) el.showPopover();
            });
        },
    },
    methods: { dispensar },
    template: `
        <div class="torradas" popover="manual" role="status" aria-live="polite">
            <div v-for="t in torradas" :key="t.id" class="torrada" :class="t.tipo">
                <Icone :nome="t.tipo === 'erro' ? 'alerta' : 'certo'"/>
                <span>{{ t.texto }}</span>
                <button type="button" aria-label="Dispensar aviso" @click="dispensar(t.id)"><Icone nome="fechar"/></button>
            </div>
        </div>`,
};

// ---------- confirmação ----------
const pergunta = reactive({ aberta: null });

/** Abre uma confirmação e resolve com null (desistiu) ou { texto }. */
export function confirmar(opcoes) {
    pergunta.aberta?.responder(null);
    return new Promise((resolve) => {
        pergunta.aberta = {
            titulo: 'Confirmar', acao: 'Confirmar', perigo: false, campo: '', ...opcoes,
            texto: '',
            responder(valor) {
                pergunta.aberta = null;
                resolve(valor);
            },
        };
    });
}

export const Confirmacao = {
    components: { Janela },
    data: () => ({ pergunta }),
    template: `
        <Janela v-if="pergunta.aberta" :titulo="pergunta.aberta.titulo" @fechar="pergunta.aberta.responder(null)">
            <form id="confirmacao" class="formulario" @submit.prevent="pergunta.aberta.responder({ texto: pergunta.aberta.texto })">
                <p>{{ pergunta.aberta.mensagem }}</p>
                <div v-if="pergunta.aberta.campo" class="campo">
                    <label for="confirmacao-texto">{{ pergunta.aberta.campo }}</label>
                    <input id="confirmacao-texto" class="entrada" maxlength="200" v-model="pergunta.aberta.texto">
                </div>
            </form>
            <template #rodape>
                <button type="button" class="botao" @click="pergunta.aberta.responder(null)">Voltar</button>
                <button class="botao primario" form="confirmacao">{{ pergunta.aberta.acao }}</button>
            </template>
        </Janela>`,
};

export const Vazio = {
    props: { titulo: String },
    template: `<div class="vazio"><h2>{{ titulo }}</h2><slot/></div>`,
};

export const STATUS = { pendente: 'Aguardando', aprovada: 'Confirmada', negada: 'Negada', cancelada: 'Cancelada' };
export const Situacao = {
    props: { status: String },
    data: () => ({ STATUS }),
    template: `<span class="etiqueta" :class="status">{{ STATUS[status] || status }}</span>`,
};
