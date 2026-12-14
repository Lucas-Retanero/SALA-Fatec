// Salas por andar, a página de uma sala (planta e agenda) e o cadastro.
import { api, ehAdmin, atualizarAvisos } from '../api.js';
import { dataCurta, diaSemana, hoje, semDomingo, somarDias } from '../datas.js';
import { Icone, Janela, Vazio, avisar, avisarErro, confirmar } from '../ui/componentes.js';
import { Bandeja, JanelaOcupacao, JanelaReservar, LOUSA, PROJECAO, alternarSlot, chaveSlot, dadosDaSala, pressionado } from '../ui/reserva.js';
import { CartaoSala, PlantaSala, DISPOSICOES, classePiso, plantaInicial } from '../ui/sala.js';

const JanelaLab = {
    components: { Icone, Janela, PlantaSala },
    props: { lab: Object },
    emits: ['fechar', 'salvo'],
    data() {
        const l = this.lab;
        return {
            f: {
                nome: l?.nome ?? '', id_andar: l?.id_andar ?? '', capacidade: l?.capacidade ?? 30,
                computadores: l?.computadores ?? 0, projecao: l?.projecao ?? 'projetor',
                lousa: l?.lousa ?? '', tipo: l?.tipo ?? '', localizacao: l?.localizacao ?? '',
                responsavel: l?.responsavel ?? '', restricoes: l?.restricoes ?? '',
                descricao: l?.descricao ?? '', manutencao: l?.manutencao ?? '', ativo: l?.ativo ?? true,
                disposicao: l?.disposicao ?? 'fileiras', por_fileira: l?.por_fileira ?? 8,
                planta: l?.planta ?? '', lugares_estimados: l?.lugares_estimados ?? false,
                softwares: l?.softwares.map((s) => s.id) ?? [],
                cursos: l?.cursos.map((c) => c.id) ?? [], extras: l?.extras ?? '', chave: l?.chave ?? '',
            },
            foto: null, cursos: [],
            previaFoto: l?.foto ? `api/fotos/${l.id}?v=${l.foto}` : '',
            quantidades: Object.fromEntries((l?.equipamentos ?? []).map((e) => [e.id, e.quantidade])),
            andares: [], softwares: [], equipamentos: [], erro: '', enviando: false, DISPOSICOES, LOUSA,
        };
    },
    async created() {
        try {
            [this.andares, this.softwares, this.equipamentos, this.cursos] = await Promise.all(
                ['/andares', '/softwares', '/equipamentos', '/cursos'].map((r) => api('GET', r)));
        } catch (e) {
            this.erro = e.message;
        }
    },
    computed: {
        fileiras() { return this.f.planta ? this.f.planta.split('/') : []; },
        desenhaPcs() { return this.f.planta.includes('c'); },
    },
    methods: {
        // Com desenho lugar a lugar, os números acompanham o desenho.
        aplicarPlanta(planta) {
            const tinhaPcs = this.desenhaPcs;
            this.f.planta = planta;
            if (!planta) return;
            this.f.capacidade = planta.replace(/[^cm]/g, '').length;
            const pcs = planta.replace(/[^c]/g, '').length;
            if (pcs || tinhaPcs) this.f.computadores = pcs;
        },
        desenharAMao() { this.aplicarPlanta(plantaInicial(this.f)); },
        trocarLugar(l, c) {
            const linhas = this.fileiras.map((f) => [...f]);
            linhas[l][c] = { c: 'm', m: '.', '.': 'c' }[linhas[l][c]];
            this.aplicarPlanta(linhas.map((f) => f.join('')).join('/'));
        },
        mudarFileiras(mais) {
            const linhas = [...this.fileiras];
            if (mais > 0 && linhas.length < 20) linhas.push(linhas[linhas.length - 1]);
            if (mais < 0 && linhas.length > 1) linhas.pop();
            this.aplicarPlanta(linhas.join('/'));
        },
        mudarColunas(mais) {
            const largura = Math.max(...this.fileiras.map((f) => f.length));
            if (largura + mais < 1 || largura + mais > 16) return;
            this.aplicarPlanta(this.fileiras.map((f) => f.padEnd(largura, '.')).map((f) => (mais > 0 ? f + 'm' : f.slice(0, -1))).join('/'));
        },
        // A foto é reduzida no navegador antes de subir.
        async escolherFoto(e) {
            const arquivo = e.target.files[0];
            if (!arquivo) return;
            try {
                const img = await createImageBitmap(arquivo);
                const escala = Math.min(1, 1200 / Math.max(img.width, img.height));
                const tela = document.createElement('canvas');
                tela.width = Math.round(img.width * escala);
                tela.height = Math.round(img.height * escala);
                tela.getContext('2d').drawImage(img, 0, 0, tela.width, tela.height);
                this.previaFoto = tela.toDataURL('image/jpeg', 0.82);
                this.foto = this.previaFoto.split(',')[1];
            } catch {
                this.erro = 'Não consegui ler essa imagem. Use JPG ou PNG.';
            }
        },
        removerFoto() {
            this.foto = '';
            this.previaFoto = '';
        },
        async salvar(cancelar = false) {
            this.erro = '';
            this.enviando = true;
            const corpo = {
                ...this.f,
                equipamentos: Object.entries(this.quantidades)
                    .filter(([, q]) => q > 0).map(([id, quantidade]) => ({ id: Number(id), quantidade })),
                cancelar_reservas: cancelar,
            };
            try {
                const r = await api(this.lab ? 'PUT' : 'POST', this.lab ? `/laboratorios/${this.lab.id}` : '/laboratorios', corpo);
                if (this.foto !== null) await api('PUT', `/laboratorios/${r.id}/foto`, { imagem: this.foto });
                avisar('Laboratório salvo.');
                atualizarAvisos();
                this.$emit('salvo');
            } catch (e) {
                if (e.dados.afetadas) {
                    const ok = await confirmar({
                        titulo: 'Cancelar reservas futuras?',
                        mensagem: `${e.message} Elas serão canceladas e os professores avisados.`,
                        acao: 'Salvar e cancelar reservas',
                    });
                    if (ok) return this.salvar(true);
                } else {
                    this.erro = e.message;
                }
            } finally {
                this.enviando = false;
            }
        },
    },
    template: `
        <Janela :titulo="lab ? 'Editar laboratório' : 'Novo laboratório'" @fechar="$emit('fechar')">
            <form id="lab" class="formulario" @submit.prevent="salvar(false)">
                <div class="colunas-2">
                    <div class="campo"><label for="l-nome">Nome</label>
                        <input id="l-nome" class="entrada" v-model="f.nome" required maxlength="50" placeholder="Ex.: Lab 104"></div>
                    <div class="campo"><label for="l-andar">Andar</label>
                        <select id="l-andar" class="entrada" v-model="f.id_andar" required>
                            <option value="" disabled>Escolha</option>
                            <option v-for="a in andares" :key="a.id" :value="a.id">{{ a.nome }}</option>
                        </select></div>
                    <div class="campo"><label for="l-cap">Lugares</label>
                        <input id="l-cap" type="number" class="entrada" v-model.number="f.capacidade" min="0" max="500" required :disabled="!!f.planta">
                        <span class="dica">{{ f.planta ? 'Acompanha o desenho abaixo.' : 'Use 0 se não souber.' }}</span></div>
                    <div class="campo"><label for="l-pc">Computadores</label>
                        <input id="l-pc" type="number" class="entrada" v-model.number="f.computadores" min="0" max="500" required :disabled="desenhaPcs"></div>
                </div>
                <div class="colunas-2">
                    <div class="campo"><label for="l-proj">Espelhamento por</label>
                        <select id="l-proj" class="entrada" v-model="f.projecao">
                            <option value="projetor">Projetor</option><option value="tv">TV</option><option value="ambos">Projetor e TV</option><option value="nenhum">Sem projeção</option>
                        </select></div>
                    <div class="campo"><label for="l-lousa">Lousa</label>
                        <select id="l-lousa" class="entrada" v-model="f.lousa">
                            <option value="">Não informado</option>
                            <option v-for="(nome, valor) in LOUSA" :key="valor" :value="valor">{{ nome }}</option>
                        </select></div>
                    <div class="campo"><label for="l-tipo">Tipo de ambiente</label>
                        <input id="l-tipo" class="entrada" v-model="f.tipo" maxlength="60" placeholder="Ex.: laboratório de informática, oficina"></div>
                    <div class="campo"><label for="l-local">Localização</label>
                        <input id="l-local" class="entrada" v-model="f.localizacao" maxlength="120" placeholder="Ex.: ao lado da biblioteca"></div>
                    <div class="campo"><label for="l-resp">Responsável pela sala</label>
                        <input id="l-resp" class="entrada" v-model="f.responsavel" maxlength="80"></div>
                    <div class="campo"><label for="l-rest">Restrições de uso</label>
                        <input id="l-rest" class="entrada" v-model="f.restricoes" maxlength="300" placeholder="Ex.: só com auxiliar presente"></div>
                </div>
                <fieldset class="disposicao">
                    <legend>Disposição da sala</legend>
                    <template v-if="!f.planta">
                        <div class="alternar" role="group" aria-label="Formato">
                        <button v-for="[valor, nome] in DISPOSICOES" :key="valor" type="button" :aria-pressed="f.disposicao === valor" @click="f.disposicao = valor">{{ nome }}</button>
                    </div>
                    <div v-if="f.disposicao !== 'u'" class="campo">
                        <label for="l-fila">{{ f.disposicao === 'ilhas' ? 'Lugares por ilha' : 'Lugares por fileira' }}</label>
                        <input id="l-fila" type="number" class="entrada" v-model.number="f.por_fileira" min="2" max="14">
                    </div>
                        <div><button type="button" class="botao pequeno contorno" @click="desenharAMao">Desenhar lugar por lugar</button></div>
                    </template>
                    <template v-else>
                        <p class="dica">Toque num quadrado para trocar: computador, lugar sem computador ou espaço vazio. A frente da sala fica em cima.</p>
                        <div class="editor-planta">
                            <div v-for="(fileira, l) in fileiras" :key="l">
                                <button v-for="(tipo, c) in fileira" :key="c" type="button" :class="{ pc: tipo === 'c', vazio: tipo === '.' }"
                                        :aria-label="'Fileira ' + (l + 1) + ', posição ' + (c + 1) + ': ' + { c: 'computador', m: 'lugar', '.': 'vazio' }[tipo]" @click="trocarLugar(l, c)">{{ { c: 'PC', m: '●', '.': '' }[tipo] }}</button>
                            </div>
                        </div>
                        <div class="editor-botoes">
                            <button type="button" class="botao pequeno contorno" @click="mudarFileiras(1)">+ Fileira</button>
                            <button type="button" class="botao pequeno contorno" @click="mudarFileiras(-1)">− Fileira</button>
                            <button type="button" class="botao pequeno contorno" @click="mudarColunas(1)">+ Coluna</button>
                            <button type="button" class="botao pequeno contorno" @click="mudarColunas(-1)">− Coluna</button>
                            <button type="button" class="botao pequeno liso" @click="aplicarPlanta('')">Voltar ao desenho automático</button>
                        </div>
                    </template>
                    <label class="marcar"><input type="checkbox" v-model="f.lugares_estimados"><span>Número de lugares é uma estimativa, ainda não conferida na sala</span></label>
                    <div class="previa-planta piso-vermelho"><PlantaSala :lab="f"/></div>
                    <span class="dica">É assim que o professor verá a sala.</span>
                </fieldset>
                <div class="campo"><label for="l-desc">Descrição</label>
                    <textarea id="l-desc" class="entrada" v-model="f.descricao" maxlength="400"></textarea></div>

                <fieldset class="opcoes">
                    <legend>Softwares instalados</legend>
                    <p v-if="!softwares.length" class="dica">Nenhum software cadastrado em Gestão.</p>
                    <label v-for="s in softwares" :key="s.id" class="marcar"><input type="checkbox" :value="s.id" v-model="f.softwares"><span>{{ s.nome }}</span></label>
                </fieldset>
                <fieldset v-if="equipamentos.length" class="opcoes">
                    <legend>Equipamentos (quantidade)</legend>
                    <label v-for="e in equipamentos" :key="e.id" class="quantidade">
                        <span>{{ e.nome }}</span>
                        <input type="number" class="entrada" min="0" max="999" v-model.number="quantidades[e.id]" placeholder="0">
                    </label>
                </fieldset>

                <div class="campo"><label for="l-chave">Onde pegar a chave</label>
                    <input id="l-chave" class="entrada" v-model="f.chave" maxlength="160" placeholder="Ex.: chave verde, na sala dos auxiliares docentes">
                    <span class="dica">Aparece para quem reservar esta sala.</span></div>
                <div class="campo"><label for="l-extras">Outras informações</label>
                    <textarea id="l-extras" class="entrada" v-model="f.extras" maxlength="600" placeholder="Uma por linha, como Nome: valor. Ex.: Ar-condicionado: sim"></textarea>
                    <span class="dica">Serve para qualquer campo que não esteja acima.</span></div>
                <div class="campo"><label for="l-foto">Foto da sala</label>
                    <img v-if="previaFoto" :src="previaFoto" alt="Prévia da foto" class="foto-sala">
                    <input id="l-foto" type="file" class="entrada" accept="image/jpeg,image/png,image/webp" @change="escolherFoto">
                    <div v-if="previaFoto"><button type="button" class="botao pequeno liso perigo" @click="removerFoto">Remover foto</button></div></div>
                <fieldset v-if="cursos.length" class="opcoes">
                    <legend>Quem pode reservar</legend>
                    <label v-for="c in cursos" :key="c.id" class="marcar"><input type="checkbox" :value="c.id" v-model="f.cursos"><span>{{ c.nome }}</span></label>
                    <span class="dica">Nenhum marcado: qualquer professor. Marcando, só quem leciona nesses cursos (a coordenação sempre pode).</span>
                </fieldset>

                <div class="campo"><label for="l-manut">Em manutenção? Descreva</label>
                    <input id="l-manut" class="entrada" v-model="f.manutencao" maxlength="200" placeholder="Deixe vazio se está disponível">
                    <span class="dica">Enquanto houver texto aqui, ninguém consegue reservar.</span></div>
                <label v-if="lab" class="marcar"><input type="checkbox" v-model="f.ativo"><span>Laboratório ativo (aparece no calendário)</span></label>
                <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}</p>
            </form>
            <template #rodape>
                <button type="button" class="botao" @click="$emit('fechar')">Voltar</button>
                <button class="botao primario" form="lab" :disabled="enviando">Salvar</button>
            </template>
        </Janela>`,
};

export const Laboratorios = {
    components: { Icone, Vazio, CartaoSala, JanelaLab },
    data: () => ({ labs: null, andares: [], erro: '', editando: false }),
    computed: {
        ehAdmin,
        porAndar() {
            return this.andares
                .map((a) => ({ ...a, labs: (this.labs ?? []).filter((l) => l.id_andar === a.id && (this.ehAdmin || l.ativo)) }))
                .filter((a) => a.labs.length);
        },
    },
    created() {
        this.carregar();
        if (this.$route.query.nova && ehAdmin()) this.editando = null;
    },
    methods: {
        classePiso,
        async carregar() {
            try {
                [this.labs, this.andares] = await Promise.all([api('GET', '/laboratorios'), api('GET', '/andares')]);
            } catch (e) {
                this.erro = e.message;
            }
        },
        salvo() {
            this.editando = false;
            this.carregar();
        },
        async apagar(lab) {
            const ok = await confirmar({
                titulo: 'Apagar laboratório', mensagem: `Apagar ${lab.nome}? Isso não pode ser desfeito.`, acao: 'Apagar',
            });
            if (!ok) return;
            try {
                await api('DELETE', `/laboratorios/${lab.id}`);
                avisar('Laboratório apagado.');
                this.carregar();
            } catch (e) {
                avisarErro(e);
            }
        },
    },
    template: `
    <div class="pagina">
        <div class="titulo-pagina">
            <h1>Salas</h1>
            <button v-if="ehAdmin" type="button" class="botao primario" @click="editando = null"><Icone nome="mais"/>Novo laboratório</button>
        </div>
        <p v-if="erro" class="alerta erro">{{ erro }}</p>
        <div v-else-if="!labs" class="esqueleto" style="height: 240px"></div>
        <Vazio v-else-if="!porAndar.length" titulo="Nenhum laboratório ainda">
            <p v-if="ehAdmin">Cadastre um andar em Gestão e depois o primeiro laboratório.</p>
            <router-link v-if="ehAdmin" class="botao" to="/gestao/cadastros">Cadastrar andares</router-link>
        </Vazio>
        <section v-for="a in porAndar" :key="a.id" class="andar" :class="classePiso(a)">
            <h2><span class="bandeira">{{ a.nome }}</span><small>{{ a.labs.length === 1 ? '1 sala' : a.labs.length + ' salas' }}</small></h2>
            <div class="salas">
                <CartaoSala v-for="lab in a.labs" :key="lab.id" :lab="lab" :piso="classePiso(a)">
                    <template v-if="ehAdmin">
                        <button type="button" class="botao pequeno liso icone-so" :aria-label="'Editar ' + lab.nome" @click="editando = lab"><Icone nome="editar"/></button>
                        <button type="button" class="botao pequeno liso icone-so" :aria-label="'Apagar ' + lab.nome" @click="apagar(lab)"><Icone nome="lixo"/></button>
                    </template>
                </CartaoSala>
            </div>
        </section>
        <JanelaLab v-if="editando !== false" :lab="editando" @fechar="editando = false" @salvo="salvo"/>
    </div>`,
};

/** Como o quadro afixado na porta: períodos nas linhas, dias nas colunas. */
export const SemanaLab = {
    components: { Icone, PlantaSala, Bandeja, JanelaReservar, JanelaOcupacao, JanelaLab },
    data: () => ({ editandoSala: false, inicio: semDomingo(hoje()), dados: null, erro: '', regras: null, andares: [], selecao: [], reservando: false, aberta: null }),
    computed: {
        ehAdmin() { return ehAdmin(); },
        dadosSala() { return dadosDaSala(this.dados.laboratorio); },
        piso() { return classePiso(this.andares.find((a) => a.id === this.dados.laboratorio.id_andar)); },
        marcados() { return new Set(this.selecao.map((s) => s.chave)); },
        encerrados() { return new Set(this.dados?.encerrados); },
        mapa() {
            const m = {};
            for (const o of this.dados?.ocupacoes ?? []) m[`${o.data}|${o.id_periodo}`] = o;
            return m;
        },
    },
    watch: {
        inicio: 'carregar',
        '$route.params.id'(id) {
            if (id) {
                this.selecao = [];
                this.carregar();
            }
        },
    },
    created() { this.carregar(); },
    methods: {
        dataCurta, diaSemana, somarDias, semDomingo, hoje, pressionado,
        async carregar() {
            this.erro = '';
            try {
                [this.dados, this.regras, this.andares] = await Promise.all([
                    api('GET', `/laboratorios/${this.$route.params.id}/semana?inicio=${this.inicio}`),
                    api('GET', '/config'),
                    api('GET', '/andares'),
                ]);
            } catch (e) {
                this.erro = e.message;
            }
        },
        celula(dia, p) {
            const lab = this.dados.laboratorio;
            const oc = this.mapa[`${dia}|${p.id}`];
            if (oc) return { tipo: oc.status === 'pendente' ? 'pendente' : oc.minha ? 'minha' : 'ocupada', oc };
            if (lab.restrita) return { tipo: 'fechada', motivo: 'Restrita' };
            if (lab.manutencao || !lab.ativo) return { tipo: 'fechada', motivo: lab.ativo ? 'Manutenção' : 'Desativado' };
            if (this.dados.bloqueios[dia]) return { tipo: 'fechada', motivo: this.dados.bloqueios[dia] };
            if (this.encerrados.has(`${dia}|${p.id}`)) return { tipo: 'fechada', motivo: 'Encerrado' };
            return { tipo: this.marcados.has(chaveSlot(lab.id, dia, p.id)) ? 'marcada' : 'livre' };
        },
        clicar(dia, p) {
            const c = this.celula(dia, p);
            if (c.oc) this.aberta = { ocupacao: c.oc, laboratorio: this.dados.laboratorio, periodo: p, encerrado: this.encerrados.has(`${dia}|${p.id}`) };
            else if (c.tipo !== 'fechada') alternarSlot(this.selecao, this.dados.laboratorio, dia, p);
        },
        rotulo(dia, p) {
            const c = this.celula(dia, p);
            const base = `${diaSemana(dia)} ${dataCurta(dia)}, ${p.codigo}`;
            if (c.oc) return `${base}: ${c.tipo === 'pendente' ? 'aguardando aprovação' : 'reservado'} para ${c.oc.professor}`;
            return c.tipo === 'fechada' ? `${base}: indisponível, ${c.motivo}` : `${base}: livre`;
        },
        concluir() {
            this.reservando = false;
            this.selecao = [];
            this.carregar();
        },
    },
    template: `
    <div class="pagina pagina-larga">
        <p><router-link to="/laboratorios" class="voltar"><Icone nome="esquerda"/>Todas as salas</router-link></p>
        <p v-if="erro" class="alerta erro">{{ erro }}</p>
        <div v-else-if="!dados" class="esqueleto" style="height: 360px"></div>
        <template v-else>
            <section class="sala-capa" :class="[piso, { 'sem-desenho': !dados.laboratorio.capacidade && !dados.laboratorio.planta }]">
                <div class="sala-capa-texto">
                    <span class="bandeira"><Icone nome="pino"/>{{ dados.laboratorio.andar }}</span>
                    <h1>{{ dados.laboratorio.nome }}</h1>
                    <img v-if="dados.laboratorio.foto" class="foto-sala" :src="'api/fotos/' + dados.laboratorio.id + '?v=' + dados.laboratorio.foto" :alt="'Foto do ' + dados.laboratorio.nome">
                    <p v-if="dados.laboratorio.manutencao" class="alerta atencao"><Icone nome="alerta"/>Em manutenção: {{ dados.laboratorio.manutencao }}</p>
                    <ul class="ficha-numeros">
                        <li v-if="dados.laboratorio.capacidade"><Icone nome="pessoa"/><span><template v-if="dados.laboratorio.lugares_estimados">cerca de </template><strong class="num">{{ dados.laboratorio.capacidade }}</strong> lugares</span></li>
                        <li><Icone nome="monitor"/><span><strong class="num">{{ dados.laboratorio.computadores }}</strong> computadores</span></li>
                    </ul>
                    <p v-if="dados.laboratorio.descricao">{{ dados.laboratorio.descricao }}</p>
                    <dl class="dados-sala"><template v-for="([nome, valor], i) in dadosSala" :key="i"><dt>{{ nome }}</dt><dd>{{ valor }}</dd></template></dl>
                    <p v-if="dados.laboratorio.cursos.length" class="dica">Reserva restrita a: {{ dados.laboratorio.cursos.map((c) => c.nome).join(', ') }}.</p>
                    <div v-if="dados.laboratorio.softwares.length" class="ficha">
                        <div><h3>Programas instalados</h3>
                        <ul class="marcadores"><li v-for="s in dados.laboratorio.softwares" :key="s.id">{{ s.nome }}</li></ul></div>
                    </div>
                    <div v-if="dados.laboratorio.equipamentos.length" class="ficha">
                        <div><h3>Equipamentos</h3>
                        <ul class="marcadores"><li v-for="e in dados.laboratorio.equipamentos" :key="e.id"><span class="num">{{ e.quantidade }}×</span> {{ e.nome }}</li></ul></div>
                    </div>
                </div>
                <figure v-if="dados.laboratorio.capacidade || dados.laboratorio.planta">
                    <PlantaSala :lab="dados.laboratorio"/>
                    <figcaption>Desenho ilustrativo.<template v-if="dados.laboratorio.lugares_estimados"> Quantidade de lugares estimada, ainda não conferida.</template></figcaption>
                    <button v-if="ehAdmin" type="button" class="botao pequeno contorno" @click="editandoSala = true"><Icone nome="editar"/>Editar assentos e dados</button>
                </figure>
            </section>

            <section class="secao">
                <div class="barra-dia">
                    <h2>Agenda da semana, <span class="num">{{ dataCurta(dados.dias[0]) }} a {{ dataCurta(dados.dias[5]) }}</span></h2>
                    <div class="navegar-dia">
                        <button type="button" class="botao icone-so" aria-label="Semana anterior" @click="inicio = somarDias(dados.dias[0], -7)"><Icone nome="esquerda"/></button>
                        <button type="button" class="botao" @click="inicio = semDomingo(hoje())">Esta semana</button>
                        <button type="button" class="botao icone-so" aria-label="Próxima semana" @click="inicio = somarDias(dados.dias[0], 7)"><Icone nome="direita"/></button>
                    </div>
                </div>
                <div class="quadro-moldura rolagem">
                    <table class="quadro semana">
                        <thead><tr>
                            <th scope="col" class="col-periodo">Período</th>
                            <th v-for="d in dados.dias" :key="d" scope="col" :class="{ agora: d === dados.hoje }">
                                <strong>{{ diaSemana(d) }}</strong><span class="num">{{ dataCurta(d) }}</span>
                            </th>
                        </tr></thead>
                        <tbody>
                            <tr v-for="p in dados.periodos" :key="p.id">
                                <th scope="row" class="col-periodo"><strong>{{ p.codigo }}</strong><span class="num">{{ p.inicio }}<br>{{ p.fim }}</span></th>
                                <td v-for="d in dados.dias" :key="d" :class="{ agora: d === dados.hoje }">
                                    <button type="button" class="celula" :class="celula(d, p).tipo" :aria-label="rotulo(d, p)" :aria-pressed="pressionado(celula(d, p))"
                                            :disabled="celula(d, p).tipo === 'fechada'" @click="clicar(d, p)">
                                        <template v-if="celula(d, p).oc">
                                            <strong>{{ celula(d, p).oc.disciplina || celula(d, p).oc.observacao }}</strong>
                                            <span>{{ celula(d, p).oc.professor }}</span>
                                        </template>
                                        <span v-else-if="celula(d, p).tipo === 'fechada'" class="motivo">{{ celula(d, p).motivo }}</span>
                                        <Icone v-else :nome="celula(d, p).tipo === 'marcada' ? 'certo' : 'mais'"/>
                                    </button>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>
        </template>
        <Bandeja :slots="selecao" @reservar="reservando = true" @limpar="selecao = []"
                 @remover="(k) => selecao = selecao.filter((s) => s.chave !== k)"/>
        <JanelaLab v-if="editandoSala" :lab="dados.laboratorio" @fechar="editandoSala = false" @salvo="editandoSala = false; carregar()"/>
            <JanelaReservar v-if="reservando && selecao.length" :slots="selecao" :regras="regras"
                        @fechar="reservando = false; carregar()" @feito="concluir"/>
        <JanelaOcupacao v-if="aberta" v-bind="aberta" @fechar="aberta = null" @mudou="aberta = null; carregar()"/>
    </div>`,
};
