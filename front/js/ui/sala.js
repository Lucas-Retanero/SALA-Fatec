// A identidade do SALA: selo, cores de andar, planta da sala, cartão de sala e
// calendário do mês.
import { api } from '../api.js';
import { hoje, paraData, paraIso } from '../datas.js';
import { Icone } from './componentes.js';

export const CORES_PISO = [
    ['verde', 'Verde'], ['azul', 'Azul'], ['roxo', 'Roxo'],
    ['laranja', 'Laranja'], ['rosa', 'Rosa'], ['vermelho', 'Vermelho'],
];

/** Classe de cor de um andar: a escolhida no cadastro ou, sem escolha, pela ordem. */
export function classePiso(andar) {
    if (andar?.cor?.startsWith('#')) return classeLivre(andar.cor);
    if (andar?.cor) return `piso-${andar.cor}`;
    const n = Math.abs(andar?.ordem ?? 0);
    return `piso-${CORES_PISO[n % 5][0]}`;
}

const criadas = new Set();
let folha;
/** Cor escolhida pela coordenação: cria a classe dela na primeira vez. */
function classeLivre(cor) {
    const classe = `piso-x${cor.slice(1)}`;
    if (!criadas.has(classe) && /^#[0-9a-f]{6}$/i.test(cor)) {
        folha ||= document.head.appendChild(document.createElement('style')).sheet;
        folha.insertRule(`.${classe} { --piso: ${cor}; --piso-fundo: color-mix(in srgb, ${cor} 8%, var(--claro)); --piso-traco: color-mix(in srgb, ${cor} 28%, var(--claro)); }`);
        criadas.add(classe);
    }
    return classe;
}

export const listarAndares = () => api('GET', '/andares');

/** A logo original do projeto; `claro` é a versão invertida, para a barra vinho. */
export const Selo = {
    props: { claro: Boolean },
    template: `<img class="selo" :src="claro ? 'Images/logo-branco.png' : 'Images/logo.png'" alt="">`,
};

export const Marca = {
    components: { Selo },
    props: { claro: Boolean },
    template: `<span class="marca"><Selo :claro="claro"/><span class="so-leitor">Fatec SALA</span></span>`,
};

export const DISPOSICOES = [
    ['fileiras', 'Fileiras'], ['bancadas', 'Bancadas'], ['u', 'Em U'], ['ilhas', 'Ilhas'],
];

const PASSO = 26; // largura de um lugar no desenho

/** Desenho feito lugar a lugar: fileiras separadas por "/", com c (computador), m (lugar) e . (vazio). */
function montarLivre(planta) {
    const fileiras = planta.split('/');
    const lugares = [];
    fileiras.forEach((fileira, l) => [...fileira].forEach((tipo, c) => {
        if (tipo !== '.') lugares.push({ x: 10 + c * PASSO, y: 36 + l * 23, pc: tipo === 'c' });
    }));
    const colunas = Math.max(5, ...fileiras.map((f) => f.length));
    return { lugares, moveis: [], largura: 16 + colunas * PASSO };
}

/** Ponto de partida do desenho lugar a lugar, a partir dos números do cadastro. */
export function plantaInicial(lab) {
    const total = Math.max(1, Math.min(Number(lab.capacidade) || 20, 200));
    let pcs = Math.min(total, Number(lab.computadores) || 0);
    const n = Math.max(2, Math.min(14, Number(lab.por_fileira) || 8), Math.ceil(total / 20));
    const fileiras = [];
    for (let i = 0; i < total; i += n) {
        const f = Array.from({ length: n }, (_, c) => (i + c >= total ? '.' : pcs-- > 0 ? 'c' : 'm'));
        f.splice(Math.ceil(n / 2), 0, '.');
        fileiras.push(f.join(''));
    }
    return fileiras.join('/');
}

/** Onde fica cada lugar (e cada móvel grande), conforme a disposição escolhida. */
function montar(total, disposicao, porFileira) {
    const lugares = [];
    const moveis = [];
    const n = Math.max(2, Math.min(14, porFileira || 8));
    const topo = 36;

    if (disposicao === 'u') {
        const lado = Math.max(2, Math.ceil(total / 4));
        const base = Math.max(3, Math.min(12, total - lado * 2));
        for (let i = 0; i < lado && lugares.length < total; i++) {
            lugares.push({ x: 10, y: topo + i * 23 });
            if (lugares.length < total) lugares.push({ x: 10 + (base + 1) * PASSO, y: topo + i * 23 });
        }
        for (let i = 0; i < base && lugares.length < total; i++) lugares.push({ x: 10 + (i + 1) * PASSO, y: topo + lado * 23 });
        // o que sobrar senta no meio
        for (let i = 0; lugares.length < total; i++) {
            const c = i % Math.max(1, base - 2);
            lugares.push({ x: 10 + (c + 2) * PASSO, y: topo + Math.floor(i / Math.max(1, base - 2)) * 28 });
        }
        return { lugares, moveis, largura: 20 + (base + 2) * PASSO };
    }

    if (disposicao === 'ilhas') {
        const meia = Math.ceil(n / 2);
        const porLinha = meia > 3 ? 2 : 3;
        const larguraIlha = meia * PASSO + 20;
        for (let i = 0; i < total; i++) {
            const ilha = Math.floor(i / n);
            const k = i % n;
            const x = 10 + (ilha % porLinha) * larguraIlha;
            const y = topo + Math.floor(ilha / porLinha) * 58;
            if (!k) moveis.push({ x: x - 4, y: y - 4, l: meia * PASSO + 4, a: 48 });
            lugares.push({ x: x + (k % meia) * PASSO, y: y + Math.floor(k / meia) * 23 });
        }
        return { lugares, moveis, largura: porLinha * larguraIlha };
    }

    const bancada = disposicao === 'bancadas';
    for (let i = 0; i < total; i++) {
        const c = i % n;
        const l = Math.floor(i / n);
        const corredor = !bancada && c >= n / 2 ? 16 : 0;
        const y = topo + l * (bancada ? 31 : 23);
        if (bancada && !c) moveis.push({ x: 6, y: y + 14, l: Math.min(n, total - i) * PASSO + 4, a: 9 });
        lugares.push({ x: 10 + c * PASSO + corredor, y });
    }
    return { lugares, moveis, largura: 28 + n * PASSO + (bancada ? -8 : 12) };
}

/**
 * Desenho da sala visto de cima, montado a partir do cadastro: um lugar para
 * cada vaga e uma tela nos lugares que têm computador. É ilustrativo.
 */
export const PlantaSala = {
    props: { lab: Object },
    computed: {
        desenho() {
            let d;
            if (this.lab.planta) {
                d = montarLivre(this.lab.planta);
            } else {
                const total = Math.max(1, Math.min(Number(this.lab.capacidade) || 1, 80));
                const pcs = Math.round(total * Math.min(1, this.lab.computadores / total));
                d = montar(total, this.lab.disposicao, this.lab.por_fileira);
                d.lugares.forEach((s, i) => { s.pc = i < pcs; });
            }
            const fundo = Math.max(36, ...d.lugares.map((s) => s.y + 17), ...d.moveis.map((m) => m.y + m.a));
            return { ...d, altura: fundo + 8 };
        },
        frente() {
            return { projetor: 'Projetor', tv: 'TV', ambos: 'Projetor e TV', nenhum: 'Lousa' }[this.lab.projecao] || 'Lousa';
        },
    },
    template: `
        <span v-if="!lab.capacidade && !lab.planta" class="sem-planta">Lugares não informados</span>
        <svg v-else class="planta" :viewBox="'0 0 ' + desenho.largura + ' ' + desenho.altura" role="img"
             :aria-label="'Planta ilustrativa: ' + lab.capacidade + ' lugares, ' + lab.computadores + ' com computador, ' + frente.toLowerCase() + ' na frente'">
            <rect class="tela" :x="desenho.largura / 2 - 38" y="3" width="76" height="6" rx="3"/>
            <text :x="desenho.largura / 2" y="21" text-anchor="middle">{{ frente }}</text>
            <rect class="mesa" x="10" y="8" width="34" height="14" rx="4"/>
            <rect v-for="(m, i) in desenho.moveis" :key="'m' + i" class="movel" :x="m.x" :y="m.y" :width="m.l" :height="m.a" rx="5"/>
            <g v-for="(s, i) in desenho.lugares" :key="i" :transform="'translate(' + s.x + ' ' + s.y + ')'">
                <rect class="mesa" width="22" height="17" rx="4"/>
                <template v-if="s.pc">
                    <rect class="tela" x="4" y="3.5" width="14" height="8" rx="1.5"/>
                    <rect class="tela" x="8" y="12.5" width="6" height="1.8" rx=".9"/>
                </template>
                <circle v-else class="lugar" cx="11" cy="8.5" r="3.4"/>
            </g>
        </svg>`,
};

/** Cartão de uma sala. Os botões de gestão entram pelo slot. */
export const CartaoSala = {
    components: { Icone, PlantaSala },
    props: { lab: Object, piso: String, livres: { type: Number, default: null }, rotuloDia: { type: String, default: 'hoje' }, proxima: { type: String, default: '' } },
    computed: {
        softwares() { return this.lab.softwares.slice(0, 3); },
        resto() { return this.lab.softwares.length - this.softwares.length; },
    },
    template: `
        <article class="bloco sala" :class="[piso, { inativa: !lab.ativo }]">
            <router-link :to="'/laboratorios/' + lab.id" class="sala-planta" tabindex="-1" aria-hidden="true">
                <img v-if="lab.foto" class="sala-foto" :src="'api/fotos/' + lab.id + '?v=' + lab.foto" alt="" loading="lazy">
                <PlantaSala v-else :lab="lab"/>
            </router-link>
            <div class="sala-corpo">
                <header>
                    <div><span class="andar-tag"><i></i>{{ lab.andar }}</span><h3>{{ lab.nome }}</h3></div>
                    <span v-if="!lab.ativo" class="etiqueta cancelada">Desativada</span>
                </header>
                <ul class="sala-numeros">
                    <li v-if="lab.capacidade"><Icone nome="pessoa"/>{{ lab.capacidade }} lugares</li>
                    <li><Icone nome="monitor"/>{{ lab.computadores }} computadores</li>
                    <li><Icone nome="projetor"/>{{ { projetor: 'Projetor', tv: 'TV', ambos: 'Projetor e TV' }[lab.projecao] || 'Sem projeção' }}</li>
                </ul>
                <ul v-if="softwares.length" class="marcadores">
                    <li v-for="s in softwares" :key="s.id">{{ s.nome }}</li>
                    <li v-if="resto">+{{ resto }}</li>
                </ul>
                <p v-if="lab.manutencao" class="sala-estado parada">Em manutenção: {{ lab.manutencao }}</p>
                <p v-else-if="lab.restrita" class="sala-estado cheia">Reserva restrita a {{ lab.restrita }}</p>
                <p v-else-if="livres !== null" class="sala-estado" :class="{ cheia: !livres }">
                    {{ livres ? livres + (livres === 1 ? ' horário livre ' : ' horários livres ') + rotuloDia : 'Sem horário livre ' + rotuloDia }}
                </p>
                <p v-if="proxima && !lab.manutencao" class="sala-proxima">A seguir: <span class="num">{{ proxima }}</span></p>
                <div class="sala-rodape">
                    <router-link class="botao pequeno contorno" :to="'/laboratorios/' + lab.id">
                        <Icone nome="calendario"/>Ver sala e agenda
                    </router-link>
                    <slot/>
                </div>
            </div>
        </article>`,
};

/** O prédio de perfil: um andar por faixa, na cor dele, com as salas que ficam ali. */
export const Predio = {
    data: () => ({ andares: [] }),
    async created() {
        try {
            const d = await api('GET', '/publico/aulas');
            this.andares = [...d.andares].reverse()
                .map((a) => ({ ...a, salas: d.salas.filter((s) => s.id_andar === a.id) }))
                .filter((a) => a.salas.length);
        } catch {
            // É só um guia: sem os dados, a tela segue sem ele.
        }
    },
    methods: { classePiso },
    template: `
        <ul v-if="andares.length" class="predio" aria-label="Laboratórios por andar">
            <li v-for="a in andares" :key="a.id" :class="classePiso(a)">
                <strong>{{ a.nome }}</strong>
                <span v-for="s in a.salas" :key="s.nome">{{ s.nome }}</span>
            </li>
        </ul>`,
};

/** A assinatura da instituição. A logo oficial aparece se o arquivo for colocado em Images/cps.png. */
export const Assinatura = {
    data: () => ({ logo: true }),
    template: `
        <p class="assinatura">
            <img v-if="logo" src="Images/cps.png" alt="Centro Paula Souza" @error="logo = false">
            <span><strong>Fatec Itaquera</strong><span>Centro Paula Souza</span></span>
        </p>`,
};

/** Mês para escolher o dia. Domingo não tem aula. */
export const MiniCalendario = {
    components: { Icone },
    props: { dia: String },
    emits: ['escolher'],
    data() {
        return { mes: this.dia.slice(0, 7) };
    },
    watch: {
        dia(d) { this.mes = d.slice(0, 7); },
    },
    computed: {
        titulo() {
            const t = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(paraData(`${this.mes}-01`));
            return t.charAt(0).toUpperCase() + t.slice(1);
        },
        casas() {
            const primeiro = paraData(`${this.mes}-01`);
            const dias = new Date(primeiro.getFullYear(), primeiro.getMonth() + 1, 0).getDate();
            const vazias = Array(primeiro.getDay()).fill(null);
            const hj = hoje();
            return vazias.concat(Array.from({ length: dias }, (_, i) => {
                const data = paraIso(new Date(primeiro.getFullYear(), primeiro.getMonth(), i + 1));
                return { data, n: i + 1, hoje: data === hj, domingo: paraData(data).getDay() === 0 };
            }));
        },
    },
    methods: {
        mudar(passo) {
            const d = paraData(`${this.mes}-01`);
            d.setMonth(d.getMonth() + passo);
            this.mes = paraIso(d).slice(0, 7);
        },
    },
    template: `
        <div class="bloco mini">
            <header>
                <button type="button" class="botao liso pequeno icone-so" aria-label="Mês anterior" @click="mudar(-1)"><Icone nome="esquerda"/></button>
                <strong aria-live="polite">{{ titulo }}</strong>
                <button type="button" class="botao liso pequeno icone-so" aria-label="Próximo mês" @click="mudar(1)"><Icone nome="direita"/></button>
            </header>
            <div class="mini-grade">
                <span v-for="(s, i) in ['D','S','T','Q','Q','S','S']" :key="'s' + i" aria-hidden="true">{{ s }}</span>
                <template v-for="(c, i) in casas" :key="i">
                    <i v-if="!c"></i>
                    <button v-else type="button" :class="{ hoje: c.hoje }" :disabled="c.domingo"
                            :aria-pressed="c.data === dia" :aria-label="c.data.split('-').reverse().join('/')"
                            @click="$emit('escolher', c.data)">{{ c.n }}</button>
                </template>
            </div>
        </div>`,
};
