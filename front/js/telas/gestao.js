// Gestão: usuários, cadastros, calendário, regras, relatórios e atividade.
import { api, baixar, ehAdmin, sessao } from '../api.js';
import { dataCompleta, hoje, somarDias } from '../datas.js';
import { Icone, Janela, Vazio, avisar, avisarErro, confirmar } from '../ui/componentes.js';
import { CORES_PISO, classePiso } from '../ui/sala.js';

const PERFIL = { Professor: 'Professor', Admin: 'Coordenação', AdminMaster: 'Administrador principal' };

/** Professores em lote: confere primeiro, cria depois e entrega as senhas. */
const JanelaImportar = {
    components: { Icone, Janela },
    emits: ['fechar', 'feito'],
    data: () => ({ csv: '', arquivo: '', previa: null, pronto: false, erro: '', enviando: false }),
    computed: {
        criados() { return this.previa?.linhas.filter((l) => l.senha_temporaria || l.email_enviado) ?? []; },
        comSenha() { return this.criados.filter((l) => l.senha_temporaria); },
    },
    methods: {
        async ler(e) {
            const f = e.target.files[0];
            if (!f) return;
            this.arquivo = f.name;
            const bytes = await f.arrayBuffer();
            try {
                this.csv = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
            } catch {
                this.csv = new TextDecoder('windows-1252').decode(bytes); // CSV salvo pelo Excel
            }
            this.enviar(false);
        },
        async enviar(confirmar) {
            this.erro = '';
            this.enviando = true;
            try {
                this.previa = await api('POST', '/usuarios/importar', { csv: this.csv, confirmar });
                if (confirmar) {
                    this.pronto = true;
                    this.$emit('feito');
                }
            } catch (e) {
                this.erro = e.message;
                if (!confirmar) this.previa = null;
            } finally {
                this.enviando = false;
            }
        },
        salvarArquivo(nome, linhas) {
            const celula = (v) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
            const texto = '\ufeff' + linhas.map((l) => l.map(celula).join(';')).join('\r\n');
            const link = document.createElement('a');
            link.href = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
            link.download = nome;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        },
        modelo() {
            this.salvarArquivo('modelo_professores.csv', [['nome', 'email', 'disciplinas'],
                ['Maria Souza', 'maria.souza@fatec.sp.gov.br', 'Banco de Dados|Engenharia de Software']]);
        },
        senhas() {
            this.salvarArquivo('senhas_temporarias.csv', [['nome', 'email', 'senha temporária'],
                ...this.comSenha.map((l) => [l.nome, l.email, l.senha_temporaria])]);
        },
    },
    template: `
        <Janela titulo="Importar professores" @fechar="$emit('fechar')">
            <div class="formulario">
                <template v-if="!pronto">
                    <p>Arquivo CSV com as colunas <strong>nome</strong>, <strong>email</strong> e, se quiser, <strong>disciplinas</strong>, separadas por <code>|</code>. No Excel, use "Salvar como" CSV.</p>
                    <div><button type="button" class="botao pequeno" @click="modelo"><Icone nome="baixar"/>Baixar modelo</button></div>
                    <div class="campo"><label for="i-arq">Planilha</label>
                        <input id="i-arq" type="file" class="entrada" accept=".csv,text/csv" @change="ler"></div>
                </template>
                <p v-else-if="comSenha.length" class="alerta neutro"><Icone nome="chave"/>Baixe as senhas agora: elas não aparecem de novo. Cada pessoa troca a sua no primeiro acesso.</p>
                <p v-else class="alerta ok"><Icone nome="certo"/>Os convites foram enviados por e-mail.</p>
                <p v-if="enviando" class="alerta neutro">Processando…</p>
                <div v-if="previa && !enviando" class="previa">
                    <p><strong class="num">{{ pronto ? criados.length : previa.validas }}</strong> de <span class="num">{{ previa.linhas.length }}</span>
                        {{ pronto ? 'cadastrados.' : 'prontos para cadastrar.' }}</p>
                    <ul class="conflitos">
                        <li v-for="(l, i) in previa.linhas" :key="i">
                            <span>{{ l.nome || l.email }}</span>
                            <span :class="{ motivo: l.erro }">{{ l.erro || l.senha_temporaria || (l.email_enviado ? 'Convite enviado' : l.email) }}</span>
                        </li>
                    </ul>
                </div>
                <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}</p>
            </div>
            <template #rodape>
                <button type="button" class="botao" @click="$emit('fechar')">{{ pronto ? 'Fechar' : 'Voltar' }}</button>
                <button v-if="pronto && comSenha.length" type="button" class="botao primario" @click="senhas">Baixar senhas</button>
                <button v-if="!pronto" type="button" class="botao primario" :disabled="!previa?.validas || enviando" @click="enviar(true)">Cadastrar</button>
            </template>
        </Janela>`,
};

const Usuarios = {
    components: { Icone, Janela, Vazio, JanelaImportar },
    data: () => ({ importando: false, lista: null, disciplinas: [], busca: '', form: null, erro: '', temporaria: null, PERFIL }),
    computed: {
        porCurso() {
            const grupos = {};
            for (const d of this.disciplinas) (grupos[d.curso] ||= []).push(d);
            return grupos;
        },
        master: () => sessao.usuario.perfil === 'AdminMaster',
        eu: () => sessao.usuario.id,
        visiveis() {
            const t = this.busca.trim().toLowerCase();
            return (this.lista ?? []).filter((u) => !t || `${u.nome} ${u.email}`.toLowerCase().includes(t));
        },
    },
    created() { this.carregar(); },
    methods: {
        cursos: (u) => [...new Set(u.disciplinas.map((d) => d.curso))].join(', '),
        async carregar() {
            try {
                [this.lista, this.disciplinas] = await Promise.all([api('GET', '/usuarios'), api('GET', '/disciplinas')]);
            } catch (e) {
                avisarErro(e);
            }
        },
        podeMexer(u) { return this.master || u.perfil === 'Professor' || u.id === this.eu; },
        abrir(u) {
            this.erro = '';
            this.form = u
                ? { id: u.id, nome: u.nome, email: u.email, perfil: u.perfil, disciplinas: u.disciplinas.map((d) => d.id) }
                : { nome: '', email: '', perfil: 'Professor', disciplinas: [] };
        },
        async salvar() {
            this.erro = '';
            try {
                if (this.form.id) {
                    await api('PUT', `/usuarios/${this.form.id}`, this.form);
                    avisar('Usuário salvo.');
                } else {
                    const r = await api('POST', '/usuarios', this.form);
                    if (r.email_enviado) avisar(`Convite enviado para ${r.email}.`);
                    else this.temporaria = r;
                }
                this.form = null;
                this.carregar();
            } catch (e) {
                this.erro = e.message;
            }
        },
        async redefinir(u) {
            const ok = await confirmar({
                titulo: 'Redefinir senha', acao: 'Redefinir',
                mensagem: `A senha atual de ${u.nome} deixa de funcionar. Com o e-mail ligado, vai um link; sem ele, aparece uma senha temporária.`,
            });
            if (!ok) return;
            try {
                const r = await api('POST', `/usuarios/${u.id}/redefinir-senha`, {});
                if (r.email_enviado) avisar(`Link enviado para ${u.email}.`);
                else this.temporaria = { nome: u.nome, email: u.email, ...r };
            } catch (e) {
                avisarErro(e);
            }
        },
        async alternar(u) {
            if (u.ativo && !await confirmar({
                titulo: 'Desativar usuário', acao: 'Desativar',
                mensagem: `${u.nome} não poderá mais entrar e as reservas futuras serão canceladas.`,
            })) return;
            try {
                await api('PUT', `/usuarios/${u.id}/ativo`, { ativo: !u.ativo });
                avisar(u.ativo ? 'Usuário desativado.' : 'Usuário reativado.');
                this.carregar();
            } catch (e) {
                avisarErro(e);
            }
        },
        async apagar(u) {
            if (!await confirmar({ titulo: 'Apagar usuário', acao: 'Apagar', mensagem: `Apagar ${u.nome}? Isso não pode ser desfeito.` })) return;
            try {
                await api('DELETE', `/usuarios/${u.id}`);
                avisar('Usuário apagado.');
                this.carregar();
            } catch (e) {
                avisarErro(e);
            }
        },
        async copiar() {
            await navigator.clipboard.writeText(this.temporaria.senha_temporaria);
            avisar('Senha copiada.');
        },
    },
    template: `
        <div class="filtros">
            <div class="busca"><Icone nome="busca"/><input type="search" class="entrada" v-model="busca" placeholder="Buscar por nome ou e-mail" aria-label="Buscar usuário"></div>
            <button type="button" class="botao empurrar" @click="importando = true"><Icone nome="baixar"/>Importar planilha</button>
            <button type="button" class="botao primario" @click="abrir(null)"><Icone nome="mais"/>Novo usuário</button>
        </div>
        <JanelaImportar v-if="importando" @fechar="importando = false" @feito="carregar"/>
        <div v-if="!lista" class="esqueleto" style="height: 240px"></div>
        <Vazio v-else-if="!visiveis.length" titulo="Ninguém encontrado"><p>Tente outro nome ou e-mail.</p></Vazio>
        <div v-else class="bloco rolagem">
            <table class="tabela empilha">
                <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Situação</th><th><span class="so-leitor">Ações</span></th></tr></thead>
                <tbody>
                    <tr v-for="u in visiveis" :key="u.id">
                        <td><strong>{{ u.nome }}</strong></td>
                        <td>{{ u.email }}</td>
                        <td data-rotulo="Perfil">{{ PERFIL[u.perfil] }}<small v-if="u.disciplinas.length" class="curso-de">{{ cursos(u) }}</small></td>
                        <td data-rotulo="Situação">
                            <span class="etiqueta" :class="u.ativo ? 'aprovada' : 'cancelada'">{{ u.ativo ? (u.trocar_senha ? 'Aguardando 1º acesso' : 'Ativo') : 'Desativado' }}</span>
                            <small v-if="u.ultimo_acesso" class="curso-de">Entrou em {{ u.ultimo_acesso.slice(0, 10).split('-').reverse().join('/') }}</small>
                        </td>
                        <td>
                            <div v-if="podeMexer(u)" class="acoes">
                                <button type="button" class="botao pequeno liso icone-so" title="Editar" :aria-label="'Editar ' + u.nome" @click="abrir(u)"><Icone nome="editar"/></button>
                                <button type="button" class="botao pequeno liso icone-so" title="Redefinir senha" :aria-label="'Redefinir senha de ' + u.nome" @click="redefinir(u)"><Icone nome="chave"/></button>
                                <button v-if="u.id !== eu" type="button" class="botao pequeno liso" @click="alternar(u)">{{ u.ativo ? 'Desativar' : 'Reativar' }}</button>
                                <button v-if="master && u.id !== eu" type="button" class="botao pequeno liso icone-so" title="Apagar" :aria-label="'Apagar ' + u.nome" @click="apagar(u)"><Icone nome="lixo"/></button>
                            </div>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>

        <Janela v-if="form" :titulo="form.id ? 'Editar usuário' : 'Novo usuário'" @fechar="form = null">
            <form id="usuario" class="formulario" @submit.prevent="salvar">
                <div class="campo"><label for="u-nome">Nome</label><input id="u-nome" class="entrada" v-model="form.nome" required maxlength="80"></div>
                <div class="campo"><label for="u-email">E-mail institucional</label><input id="u-email" type="email" class="entrada" v-model="form.email" required maxlength="120"></div>
                <div class="campo"><label for="u-perfil">Perfil</label>
                    <select id="u-perfil" class="entrada" v-model="form.perfil" :disabled="form.id === eu">
                        <option value="Professor">Professor</option>
                        <option v-if="master || form.perfil === 'Admin'" value="Admin">Coordenação</option>
                        <option v-if="master || form.perfil === 'AdminMaster'" value="AdminMaster">Administrador principal</option>
                    </select></div>
                <p v-if="!form.id" class="alerta neutro"><Icone nome="chave"/>O sistema gera uma senha temporária, trocada no primeiro acesso.</p>
                <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}</p>
                <fieldset v-if="form.perfil === 'Professor'" class="materias">
                    <legend>Matérias que leciona</legend>
                    <p v-if="!disciplinas.length" class="dica">Cadastre cursos e disciplinas primeiro, nas outras abas.</p>
                    <div v-for="(lista, curso) in porCurso" :key="curso">
                        <h4>{{ curso }}</h4>
                        <div class="opcoes">
                            <label v-for="d in lista" :key="d.id" class="marcar"><input type="checkbox" :value="d.id" v-model="form.disciplinas"><span>{{ d.nome }}</span></label>
                        </div>
                    </div>
                    <span class="dica">Na hora de reservar, o professor vê só estas.</span>
                </fieldset>
            </form>
            <template #rodape>
                <button type="button" class="botao" @click="form = null">Voltar</button>
                <button class="botao primario" form="usuario">{{ form.id ? 'Salvar' : 'Criar usuário' }}</button>
            </template>
        </Janela>

        <Janela v-if="temporaria" titulo="Senha temporária" @fechar="temporaria = null">
            <p>Entregue a {{ temporaria.nome }} ({{ temporaria.email }}). Ela não aparece de novo.</p>
            <p class="senha senha-grande">{{ temporaria.senha_temporaria }}</p>
            <template #rodape>
                <button type="button" class="botao" @click="copiar"><Icone nome="copiar"/>Copiar</button>
                <button type="button" class="botao primario" @click="temporaria = null">Pronto</button>
            </template>
        </Janela>`,
};

const DIAS = [['1', 'Seg'], ['2', 'Ter'], ['3', 'Qua'], ['4', 'Qui'], ['5', 'Sex'], ['6', 'Sáb']];
const nomesDias = (v) => (v === '1,2,3,4,5,6' ? 'Seg a sáb'
    : DIAS.filter(([n]) => String(v).includes(n)).map(([, nome]) => nome).join(', '));

/** Formulário e lista genéricos para os cadastros simples. */
const Cadastro = {
    components: { Icone, Janela },
    props: { recurso: String, titulo: String, singular: String, campos: Array, matriz: Boolean },
    data: () => ({ lista: null, form: null, opcoes: {}, erro: '', DIAS }),
    created() { this.carregar(); },
    methods: {
        classePiso,
        async carregar() {
            try {
                for (const c of this.campos) if (c.fonte) this.opcoes[c.nome] = await api('GET', `/${c.fonte}`);
                this.lista = await api('GET', `/${this.recurso}`);
            } catch (e) {
                avisarErro(e);
            }
        },
        dia(campo, n, marcado) {
            const atual = new Set(String(this.form[campo]).split(',').filter(Boolean));
            marcado ? atual.add(n) : atual.delete(n);
            this.form[campo] = [...atual].sort().join(',');
        },
        abrir(item) {
            this.erro = '';
            this.form = item ? { ...item } : Object.fromEntries(this.campos.map((c) => [c.nome, c.padrao ?? '']));
        },
        exibir(item, campo) {
            const v = item[campo.coluna || campo.nome];
            if (campo.tipo === 'dias') return nomesDias(v);
            if (campo.opcoes) return campo.opcoes.find(([valor]) => valor === v)?.[1] ?? (v ? 'Personalizada' : campo.vazio);
            return campo.tipo === 'date' && v ? dataCompleta(v) : v;
        },
        async salvar(cancelar = false) {
            this.erro = '';
            try {
                await api(this.form.id ? 'PUT' : 'POST', this.form.id ? `/${this.recurso}/${this.form.id}` : `/${this.recurso}`,
                    { ...this.form, cancelar_reservas: cancelar });
                avisar('Salvo.');
                this.form = null;
                this.carregar();
            } catch (e) {
                if (e.dados.afetadas) {
                    const ok = await confirmar({
                        titulo: 'Cancelar reservas?', acao: 'Bloquear e cancelar',
                        mensagem: `${e.message} Elas serão canceladas e os professores avisados.`,
                    });
                    if (ok) this.salvar(true);
                } else {
                    this.erro = e.message;
                }
            }
        },
        async carregarMatriz() {
            if (!await confirmar({
                titulo: 'Carregar a matriz do DSM', acao: 'Carregar',
                mensagem: 'Cadastra as disciplinas presenciais dos 6 semestres do DSM que ainda não existem. Nada é apagado.',
            })) return;
            try {
                const r = await api('POST', '/disciplinas/matriz-dsm', {});
                avisar(r.total ? `${r.total} disciplina(s) cadastrada(s).` : 'A matriz já estava toda cadastrada.');
                this.carregar();
            } catch (e) {
                avisarErro(e);
            }
        },
        async apagar(item) {
            const nome = item.nome || item.codigo || item.motivo;
            if (!await confirmar({ titulo: `Apagar ${this.singular}`, mensagem: `Apagar "${nome}"?`, acao: 'Apagar' })) return;
            try {
                const r = await api('DELETE', `/${this.recurso}/${item.id}`);
                avisar(r.desativado ? 'Já usado em reservas: foi apenas desativado.' : 'Apagado.');
                this.carregar();
            } catch (e) {
                avisarErro(e);
            }
        },
    },
    template: `
        <section class="bloco">
            <header class="bloco-cabeca">
                <h2>{{ titulo }}</h2>
                <span class="acoes">
                    <button v-if="matriz" type="button" class="botao pequeno liso" @click="carregarMatriz">Carregar matriz do DSM</button>
                    <button type="button" class="botao pequeno" @click="abrir(null)"><Icone nome="mais"/>Adicionar</button>
                </span>
            </header>
            <div v-if="!lista" class="esqueleto" style="height: 80px; margin: 14px"></div>
            <p v-else-if="!lista.length" class="bloco-vazio">Nada cadastrado.</p>
            <div v-else class="rolagem">
                <table class="tabela empilha">
                    <thead><tr><th v-for="c in campos" :key="c.nome">{{ c.rotulo }}</th><th><span class="so-leitor">Ações</span></th></tr></thead>
                    <tbody>
                        <tr v-for="item in lista" :key="item.id">
                            <td v-for="c in campos" :key="c.nome" :data-rotulo="c === campos[0] ? null : c.rotulo"><span v-if="c.opcoes" class="cor-amostra" :class="classePiso(item)"></span>{{ exibir(item, c) }}<span v-if="c === campos[0] && item.ativo === 0" class="etiqueta cancelada"> desativado</span></td>
                            <td><div class="acoes">
                                <button type="button" class="botao pequeno liso icone-so" :aria-label="'Editar ' + (item.nome || item.codigo || item.motivo)" @click="abrir(item)"><Icone nome="editar"/></button>
                                <button type="button" class="botao pequeno liso icone-so" :aria-label="'Apagar ' + (item.nome || item.codigo || item.motivo)" @click="apagar(item)"><Icone nome="lixo"/></button>
                            </div></td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </section>
        <Janela v-if="form" :titulo="(form.id ? 'Editar ' : 'Adicionar ') + singular" @fechar="form = null">
            <form :id="'form-' + recurso" class="formulario" @submit.prevent="salvar(false)">
                <div v-for="c in campos" :key="c.nome" class="campo">
                    <label :for="recurso + c.nome">{{ c.rotulo }}</label>
                    <select v-if="c.fonte" :id="recurso + c.nome" class="entrada" v-model="form[c.nome]" required>
                        <option value="" disabled>Escolha</option>
                        <option v-for="o in opcoes[c.nome]" :key="o.id" :value="o.id">{{ o.nome }}</option>
                    </select>
                    <div v-if="c.tipo === 'cor'" class="cores" role="group" :aria-label="c.rotulo">
                        <button type="button" class="cor-automatica" :aria-pressed="!form.cor" @click="form.cor = ''">Automática</button>
                        <button v-for="[valor, nome] in c.opcoes" :key="valor" type="button" class="cor-opcao" :class="'piso-' + valor"
                                :aria-pressed="form.cor === valor" :aria-label="nome" :title="nome" @click="form.cor = valor"></button>
                        <label class="cor-livre" :class="{ escolhida: form.cor?.startsWith('#') }">Outra cor
                            <input type="color" :value="form.cor?.startsWith('#') ? form.cor : '#1f4e79'" @input="form.cor = $event.target.value">
                        </label>
                        <span class="previa-andar" :class="classePiso(form)">{{ form.nome || 'Nome do andar' }}</span>
                    </div>
                    <div v-else-if="c.tipo === 'dias'" class="dias-semana" role="group" :aria-label="c.rotulo">
                        <label v-for="[n, nome] in DIAS" :key="n" class="marcar">
                            <input type="checkbox" :checked="String(form[c.nome]).includes(n)" @change="dia(c.nome, n, $event.target.checked)"><span>{{ nome }}</span></label>
                    </div>
                    <select v-else-if="c.opcoes" :id="recurso + c.nome" class="entrada" v-model="form[c.nome]">
                        <option value="">{{ c.vazio }}</option>
                        <option v-for="[valor, nome] in c.opcoes" :key="valor" :value="valor">{{ nome }}</option>
                    </select>
                    <input v-else :id="recurso + c.nome" class="entrada" :type="c.tipo || 'text'" v-model="form[c.nome]" :required="!c.opcional">
                </div>
                <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}</p>
            </form>
            <template #rodape>
                <button type="button" class="botao" @click="form = null">Voltar</button>
                <button class="botao primario" :form="'form-' + recurso">Salvar</button>
            </template>
        </Janela>`,
};

const NOME = { nome: 'nome', rotulo: 'Nome' };

const Cadastros = {
    components: { Cadastro },
    data: () => ({
        itens: [
            { recurso: 'andares', titulo: 'Andares', singular: 'andar', campos: [NOME, { nome: 'ordem', rotulo: 'Ordem', tipo: 'number', padrao: 0 }, { nome: 'cor', rotulo: 'Cor', tipo: 'cor', opcoes: CORES_PISO, vazio: 'Automática', opcional: true }] },
            { recurso: 'cursos', titulo: 'Cursos', singular: 'curso', campos: [NOME] },
            { recurso: 'disciplinas', titulo: 'Disciplinas', singular: 'disciplina', campos: [NOME, { nome: 'id_curso', rotulo: 'Curso', fonte: 'cursos', coluna: 'curso' }, { nome: 'semestre', rotulo: 'Semestre', tipo: 'number', padrao: 0, opcional: true }], matriz: true },
            { recurso: 'softwares', titulo: 'Softwares', singular: 'software', campos: [NOME] },
            { recurso: 'equipamentos', titulo: 'Equipamentos', singular: 'equipamento', campos: [NOME] },
        ],
    }),
    template: `<div class="duas-colunas"><div v-for="i in itens" :key="i.recurso"><Cadastro v-bind="i"/></div></div>`,
};

const Calendario = {
    components: { Cadastro },
    data: () => ({
        bloqueios: [
            { nome: 'motivo', rotulo: 'Motivo' },
            { nome: 'inicio', rotulo: 'De', tipo: 'date' },
            { nome: 'fim', rotulo: 'Até', tipo: 'date', opcional: true },
        ],
        periodos: [
            { nome: 'codigo', rotulo: 'Código' },
            { nome: 'inicio', rotulo: 'Início', tipo: 'time' },
            { nome: 'fim', rotulo: 'Fim', tipo: 'time' },
            { nome: 'dias', rotulo: 'Dias', tipo: 'dias', padrao: '1,2,3,4,5,6' },
        ],
        semestres: [
            { nome: 'nome', rotulo: 'Nome' },
            { nome: 'inicio', rotulo: 'De', tipo: 'date' },
            { nome: 'fim', rotulo: 'Até', tipo: 'date' },
        ],
    }),
    template: `
        <div class="duas-colunas">
            <div class="secao">
                <Cadastro recurso="semestres" titulo="Semestres letivos" singular="semestre" :campos="semestres"/>
                <p class="dica">Com semestres cadastrados, professor só reserva dentro deles.</p>
                <Cadastro recurso="bloqueios" titulo="Feriados e recessos" singular="bloqueio" :campos="bloqueios"/>
            </div>
            <div><Cadastro recurso="periodos" titulo="Períodos de aula" singular="período" :campos="periodos"/></div>
        </div>`,
};

const Regras = {
    components: { Icone },
    data: () => ({ f: null, erro: '' }),
    async created() {
        try {
            this.f = await api('GET', '/config');
        } catch (e) {
            avisarErro(e);
        }
    },
    methods: {
        async salvar() {
            this.erro = '';
            try {
                this.f = await api('PUT', '/config', this.f);
                avisar('Regras salvas.');
            } catch (e) {
                this.erro = e.message;
            }
        },
    },
    template: `
        <form v-if="f" class="bloco estreito" @submit.prevent="salvar"><div class="bloco-corpo formulario">
            <fieldset class="opcoes em-coluna">
                <legend>Quando a reserva de um professor precisa de aprovação</legend>
                <label class="marcar"><input type="radio" value="recorrentes" v-model="f.aprovacao"><span>Só quando repete semanalmente</span></label>
                <label class="marcar"><input type="radio" value="sempre" v-model="f.aprovacao"><span>Sempre</span></label>
                <label class="marcar"><input type="radio" value="nunca" v-model="f.aprovacao"><span>Nunca: horário livre é confirmado na hora</span></label>
            </fieldset>
            <div class="campo"><label for="g-antec">Antecedência máxima, em dias</label>
                <input id="g-antec" type="number" class="entrada" min="1" max="400" v-model.number="f.antecedencia_max_dias" required></div>
            <div class="campo"><label for="g-min">Antecedência mínima, em horas</label>
                <input id="g-min" type="number" class="entrada" min="0" max="336" v-model.number="f.antecedencia_min_horas" required>
                <span class="dica">0 permite reservar até o fim do próprio período.</span></div>
            <div class="campo"><label for="g-limite">Reservas ativas por professor</label>
                <input id="g-limite" type="number" class="entrada" min="0" max="500" v-model.number="f.limite_ativas" required>
                <span class="dica">0 significa sem limite.</span></div>
            <div class="campo"><label for="g-fim">Fim do semestre</label>
                <input id="g-fim" type="date" class="entrada" v-model="f.fim_semestre">
                <span class="dica">Data final sugerida nas reservas semanais. Se houver semestre cadastrado na aba Calendário, vale o dele.</span></div>
            <div class="campo"><label for="g-rep">Máximo de semanas numa reserva repetida</label>
                <input id="g-rep" type="number" class="entrada" min="0" max="60" v-model.number="f.max_repeticoes" required>
                <span class="dica">Vale para professores. 0 significa sem limite.</span></div>
            <div class="campo"><label for="g-aviso">Recado na tela de entrada</label>
                <textarea id="g-aviso" class="entrada" v-model="f.aviso_login" maxlength="300" placeholder="Deixe vazio para não mostrar"></textarea></div>
            <div class="campo"><label for="g-manut">Sistema em manutenção? Descreva</label>
                <input id="g-manut" class="entrada" v-model="f.manutencao_sistema" maxlength="300" placeholder="Deixe vazio se está normal">
                <span class="dica">Enquanto houver texto, professores consultam mas não criam, mudam nem cancelam reservas.</span></div>
            <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}</p>
            <div><button class="botao primario">Salvar regras</button></div>
        </div></form>`,
};

const Barras = {
    props: { titulo: String, itens: Array },
    computed: {
        maior() { return Math.max(1, ...this.itens.map((i) => i.total)); },
    },
    template: `
        <section class="bloco"><div class="bloco-corpo">
            <h2>{{ titulo }}</h2>
            <p v-if="!itens.length" class="dica">Sem reservas no intervalo.</p>
            <ul class="barras">
                <li v-for="i in itens" :key="i.nome">
                    <span>{{ i.nome }}</span>
                    <span class="trilho"><span :style="{ width: (i.total / maior * 100) + '%' }"></span></span>
                    <strong class="num">{{ i.total }}</strong>
                </li>
            </ul>
        </div></section>`,
};

const Relatorios = {
    components: { Icone, Barras },
    data: () => ({ de: somarDias(hoje(), -30), ate: somarDias(hoje(), 30), r: null, erro: '' }),
    computed: {
        ocupacao() {
            const fracao = this.r?.vagas ? this.r.total / this.r.vagas : 0;
            return fracao.toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
        },
    },
    created() { this.carregar(); },
    methods: {
        async carregar() {
            this.erro = '';
            try {
                this.r = await api('GET', `/relatorios/uso?de=${this.de}&ate=${this.ate}`);
            } catch (e) {
                this.erro = e.message;
            }
        },
        async exportar() {
            try {
                await baixar(`/relatorios/reservas.csv?de=${this.de}&ate=${this.ate}`, `reservas_${this.de}_${this.ate}.csv`);
            } catch (e) {
                avisarErro(e);
            }
        },
    },
    template: `
        <form class="filtros" @submit.prevent="carregar">
            <label class="em-linha">De <input type="date" class="entrada" v-model="de" required></label>
            <label class="em-linha">Até <input type="date" class="entrada" v-model="ate" required></label>
            <button class="botao">Atualizar</button>
            <button type="button" class="botao empurrar" @click="exportar"><Icone nome="baixar"/>Exportar planilha</button>
        </form>
        <p v-if="erro" class="alerta erro">{{ erro }}</p>
        <template v-else-if="r">
            <p class="resumo-uso"><strong class="num">{{ r.total }}</strong> reservas confirmadas,
                <strong class="num">{{ ocupacao }}</strong> dos <span class="num">{{ r.vagas }}</span> horários letivos do intervalo.</p>
            <div class="duas-colunas">
                <Barras titulo="Por laboratório" :itens="r.por_laboratorio"/>
                <Barras titulo="Por período" :itens="r.por_periodo"/>
                <Barras titulo="Por professor" :itens="r.por_professor"/>
            </div>
        </template>`,
};

const Atividade = {
    components: { Vazio },
    data: () => ({ lista: null }),
    async created() {
        try {
            this.lista = await api('GET', '/logs');
        } catch (e) {
            avisarErro(e);
        }
    },
    methods: {
        quando(t) { return `${dataCompleta(t.slice(0, 10))} ${t.slice(11, 16)}`; },
    },
    template: `
        <div v-if="!lista" class="esqueleto" style="height: 240px"></div>
        <Vazio v-else-if="!lista.length" titulo="Nada registrado ainda"/>
        <div v-else class="bloco rolagem">
            <table class="tabela empilha">
                <thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Detalhe</th></tr></thead>
                <tbody>
                    <tr v-for="g in lista" :key="g.id">
                        <td class="num">{{ quando(g.criado_em) }}</td>
                        <td>{{ g.usuario || 'Sistema' }}</td>
                        <td>{{ g.acao }} {{ g.alvo }}</td>
                        <td>{{ g.detalhe }}</td>
                    </tr>
                </tbody>
            </table>
        </div>`,
};

// markRaw: são componentes, o Vue não precisa torná-los reativos.
const ABAS = Vue.markRaw({
    usuarios: ['Usuários', Usuarios],
    cadastros: ['Cadastros', Cadastros],
    calendario: ['Calendário', Calendario],
    regras: ['Regras', Regras],
    relatorios: ['Relatórios', Relatorios],
    atividade: ['Atividade', Atividade],
});

export const Gestao = {
    data: () => ({ ABAS }),
    computed: {
        ehAdmin,
        aba() { return ABAS[this.$route.params.aba] ? this.$route.params.aba : 'usuarios'; },
    },
    template: `
    <div class="pagina">
        <div class="titulo-pagina"><h1>Gestão</h1></div>
        <nav class="alternar abas-gestao" aria-label="Seções da gestão">
            <router-link v-for="([nome], chave) in ABAS" :key="chave" :to="'/gestao/' + chave" :class="{ ativo: aba === chave }">{{ nome }}</router-link>
        </nav>
        <component :is="ABAS[aba][1]" :key="aba"/>
    </div>`,
};
