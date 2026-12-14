// Entrar, pedir acesso, conta e a consulta das aulas para os alunos.
import { api, entrar, sair, sessao, atualizarAvisos } from '../api.js';
import { dataLonga, diaSemana, hoje, paraData, segundaDe, semDomingo, somarDias } from '../datas.js';
import { Icone, Vazio, avisar } from '../ui/componentes.js';
import { Marca, Selo, Predio, Assinatura, classePiso } from '../ui/sala.js';
import { CampoSenha, Criterios, senhaForte } from '../ui/senha.js';

const SUPORTE = 'https://suporte.fatecitaquera.com.br/index.php?a=add&category=1';

export const Entrar = {
    components: { Icone, Selo, Predio, Assinatura, CampoSenha },
    data: () => ({
        SUPORTE, modo: 'entrar', email: '', senha: '',
        pedido: { nome: '', email: '', mensagem: '' }, enviado: false,
        erro: '', enviando: false, linkPedido: false,
        porEmail: false, espera: 0, aviso: '', manutencao: '',
    }),
    async created() {
        try {
            const r = await api('GET', '/acesso');
            this.porEmail = r.email;
            this.aviso = r.aviso;
            this.manutencao = r.manutencao;
        } catch { /* sem a resposta, oferece só a coordenação e o suporte */ }
    },
    beforeUnmount() { clearInterval(this.relogio); },
    methods: {
        async login() {
            this.erro = '';
            this.enviando = true;
            try {
                const r = await api('POST', '/login', { email: this.email, senha: this.senha });
                entrar(r.token, r.usuario);
                atualizarAvisos();
                this.$router.push(r.usuario.trocar_senha ? '/conta' : (this.$route.query.ir || '/'));
            } catch (e) {
                this.erro = e.message;
            } finally {
                this.enviando = false;
            }
        },
        async pedir() {
            this.erro = '';
            this.enviando = true;
            try {
                await api('POST', '/solicitacoes', this.pedido);
                this.enviado = true;
            } catch (e) {
                this.erro = e.message;
            } finally {
                this.enviando = false;
            }
        },
        async esqueci() {
            this.erro = '';
            this.enviando = true;
            try {
                await api('POST', '/senha/esqueci', { email: this.email });
                this.linkPedido = true;
                // O servidor só manda um e-mail a cada dois minutos por conta.
                this.espera = 120;
                clearInterval(this.relogio);
                this.relogio = setInterval(() => { if (--this.espera <= 0) clearInterval(this.relogio); }, 1000);
            } catch (e) {
                this.erro = e.message;
            } finally {
                this.enviando = false;
            }
        },
        trocar(modo) {
            this.linkPedido = false;
            this.modo = modo;
            this.erro = '';
            this.enviado = false;
        },
    },
    template: `
    <main class="acesso">
        <section class="acesso-marca">
            <router-link to="/" class="acesso-logo" aria-label="Página inicial"><Selo claro/></router-link>
            <div>
                <p class="acesso-frase">Os laboratórios da Fatec, organizados por quem usa.</p>
                <Predio/>
            </div>
            <footer>
                <router-link to="/" class="acesso-voltar"><Icone nome="esquerda"/>Sou aluno, quero ver as aulas</router-link>
                <Assinatura/>
            </footer>
        </section>

        <section class="acesso-form">
            <header class="acesso-topo">
                <router-link to="/" aria-label="Página inicial"><Selo claro/></router-link>
                <p>Reserva de laboratórios</p>
            </header>
            <div class="acesso-cartao">
                <button v-if="modo !== 'entrar'" type="button" class="acesso-volta" @click="trocar('entrar')"><Icone nome="esquerda"/>Voltar ao login</button>
                <header>
                    <h1>{{ { entrar: 'Entrar', pedir: 'Pedir acesso', esqueci: linkPedido ? 'Confira seu e-mail' : 'Recuperar senha' }[modo] }}</h1>
                    <p v-if="modo === 'entrar'">Para professores e coordenação.</p>
                    <p v-else-if="modo === 'pedir'">A coordenação analisa o pedido e envia o seu acesso.</p>
                    <p v-else-if="linkPedido">Se houver uma conta para <strong>{{ email }}</strong>, o link chega em instantes e vale por 1 hora. Olhe também o spam.</p>
                    <p v-else-if="porEmail">Informe seu e-mail e enviaremos um link para criar uma senha nova.</p>
                    <p v-else>O envio por e-mail não está ligado. Use uma das opções abaixo.</p>
                </header>

                <p v-if="modo === 'entrar' && manutencao" class="alerta atencao"><Icone nome="alerta"/>Em manutenção: {{ manutencao }}</p>
                <p v-if="modo === 'entrar' && aviso" class="alerta neutro"><Icone nome="info"/>{{ aviso }}</p>
                <form v-if="modo === 'entrar'" class="formulario" @submit.prevent="login">
                    <div class="campo"><label for="email">E-mail institucional</label>
                        <input id="email" type="email" class="entrada" v-model="email" autocomplete="username" placeholder="nome@cps.sp.gov.br" required></div>
                    <div class="campo"><label for="senha">Senha</label>
                        <CampoSenha id="senha" v-model="senha" autocomplete="current-password" required/>
                        <button type="button" class="link acesso-esqueci" @click="trocar('esqueci')">Esqueci minha senha</button></div>
                    <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}</p>
                    <button class="botao primario grande" :disabled="enviando"><span v-if="enviando" class="girando"></span>Entrar</button>
                </form>

                <template v-else-if="modo === 'esqueci'">
                    <form v-if="porEmail && !linkPedido" class="formulario" @submit.prevent="esqueci">
                        <div class="campo"><label for="e-email">E-mail institucional</label><input id="e-email" type="email" class="entrada" v-model="email" autocomplete="username" placeholder="nome@cps.sp.gov.br" required></div>
                        <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}</p>
                        <button class="botao primario grande" :disabled="enviando"><span v-if="enviando" class="girando"></span>Enviar link</button>
                    </form>
                    <div v-else-if="linkPedido" class="formulario">
                        <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}</p>
                        <button type="button" class="botao grande" :disabled="espera > 0 || enviando" @click="esqueci">
                            {{ espera > 0 ? 'Reenviar em ' + espera + ' s' : 'Reenviar o link' }}</button>
                        <button type="button" class="link" @click="linkPedido = false">Usar outro e-mail</button>
                    </div>
                    <div class="acesso-opcoes">
                        <h2>{{ porEmail ? 'Outras formas de recuperar' : 'Como recuperar' }}</h2>
                        <ul>
                            <li><Icone nome="pessoa"/><div><strong>Falar com a coordenação</strong><span>Ela gera uma senha temporária, que você troca ao entrar.</span></div></li>
                            <li><Icone nome="ajuda"/><div><strong><a :href="SUPORTE" target="_blank" rel="noopener">Abrir um chamado no suporte</a></strong><span>Para quando não tiver mais acesso ao e-mail.</span></div></li>
                        </ul>
                    </div>
                </template>

                <form v-else-if="!enviado" class="formulario" @submit.prevent="pedir">
                    <div class="campo"><label for="p-nome">Nome completo</label><input id="p-nome" class="entrada" v-model="pedido.nome" required maxlength="80"></div>
                    <div class="campo"><label for="p-email">E-mail institucional</label><input id="p-email" type="email" class="entrada" v-model="pedido.email" required maxlength="120"></div>
                    <div class="campo"><label for="p-msg">Curso, matérias e coordenador</label><textarea id="p-msg" class="entrada" v-model="pedido.mensagem" maxlength="400"></textarea></div>
                    <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}</p>
                    <button class="botao primario grande" :disabled="enviando">Enviar pedido</button>
                </form>
                <p v-else class="alerta ok" role="status"><Icone nome="certo"/>Pedido enviado. A coordenação vai analisar e você receberá o acesso.</p>

                <div v-if="modo === 'entrar'" class="acesso-primeiro">
                    <p class="acesso-divisor"><span>Primeiro acesso?</span></p>
                    <button type="button" class="botao grande" @click="trocar('pedir')">Pedir acesso</button>
                </div>
            </div>
            <nav class="acesso-links" aria-label="Outros acessos">
                <router-link to="/" class="acesso-aluno">Sou aluno, ver as aulas</router-link>
                <router-link to="/como-funciona">Como funciona</router-link>
                <a :href="SUPORTE" target="_blank" rel="noopener">Suporte</a>
            </nav>
            <Assinatura/>
        </section>
    </main>`,
};

/** Aberta pelo link do e-mail: convite ou redefinição. */
export const DefinirSenha = {
    components: { Icone, Marca, CampoSenha, Criterios },
    data: () => ({ nova: '', repetida: '', erro: '', enviando: false }),
    // O aviso some assim que a pessoa volta a digitar.
    watch: { nova() { this.erro = ''; }, repetida() { this.erro = ''; } },
    methods: {
        async salvar() {
            this.erro = '';
            if (!senhaForte(this.nova)) {
                this.erro = 'A senha ainda não cumpre todos os itens da lista.';
                return;
            }
            if (this.nova !== this.repetida) {
                this.erro = 'As duas senhas não são iguais.';
                return;
            }
            this.enviando = true;
            try {
                await api('POST', '/senha/definir', { codigo: this.$route.query.codigo, nova: this.nova });
                sair();
                avisar('Senha criada. Entre com o seu e-mail.');
                this.$router.replace('/entrar');
            } catch (e) {
                this.erro = e.message;
            } finally {
                this.enviando = false;
            }
        },
    },
    template: `
    <div>
        <header class="topo"><router-link to="/" class="topo-marca"><Marca claro/></router-link></header>
        <main class="pagina estreita">
            <div class="titulo-pagina"><h1>Crie sua senha</h1></div>
            <section class="bloco"><div class="bloco-corpo">
                <form class="formulario" @submit.prevent="salvar">
                    <div class="campo"><label for="d-nova">Nova senha</label>
                        <CampoSenha id="d-nova" v-model="nova" autocomplete="new-password" required/>
                        <Criterios :senha="nova"/></div>
                    <div class="campo"><label for="d-rep">Repita a senha</label>
                        <CampoSenha id="d-rep" v-model="repetida" autocomplete="new-password" required/></div>
                    <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}</p>
                    <div><button class="botao primario" :disabled="enviando">Salvar senha</button></div>
                </form>
            </div></section>
        </main>
    </div>`,
};

export const Conta = {
    components: { Icone, CampoSenha, Criterios },
    data: () => ({ atual: '', nova: '', repetida: '', erro: '', enviando: false, nome: sessao.usuario?.nome ?? '', ramal: sessao.usuario?.ramal ?? '' }),
    computed: {
        usuario: () => sessao.usuario,
        cursos() {
            const grupos = {};
            for (const d of this.usuario.disciplinas ?? []) (grupos[d.curso] ||= []).push(d.nome);
            return grupos;
        },
    },
    // O aviso some assim que a pessoa volta a digitar.
    watch: { nova() { this.erro = ''; }, repetida() { this.erro = ''; } },
    methods: {
        async salvarDados() {
            try {
                const u = await api('PUT', '/me', { nome: this.nome, ramal: this.ramal });
                entrar(sessao.token, { ...sessao.usuario, ...u });
                avisar('Dados salvos.');
            } catch (e) {
                avisar(e.message);
            }
        },
        async salvar() {
            this.erro = '';
            if (!senhaForte(this.nova)) {
                this.erro = 'A senha nova ainda não cumpre todos os itens da lista.';
                return;
            }
            if (this.nova !== this.repetida) {
                this.erro = 'As duas senhas novas não são iguais.';
                return;
            }
            this.enviando = true;
            try {
                const primeira = this.usuario.trocar_senha;
                const r = await api('PUT', '/me/senha', { atual: this.atual, nova: this.nova });
                entrar(r.token, r.usuario);
                avisar('Senha alterada.');
                this.atual = this.nova = this.repetida = '';
                if (primeira) {
                    atualizarAvisos();
                    this.$router.push('/');
                }
            } catch (e) {
                this.erro = e.message;
            } finally {
                this.enviando = false;
            }
        },
    },
    template: `
    <div class="pagina">
        <div class="titulo-pagina"><h1>{{ usuario.trocar_senha ? 'Crie sua senha' : 'Minha conta' }}</h1></div>
        <div class="conta" :class="{ so: usuario.trocar_senha }">
            <section v-if="!usuario.trocar_senha" class="bloco"><div class="bloco-corpo formulario">
                <h2>Seus dados</h2>
                <dl class="dados"><dt>E-mail</dt><dd>{{ usuario.email }}</dd></dl>
                <form class="formulario" @submit.prevent="salvarDados">
                    <div class="campo"><label for="m-nome">Nome que aparece nas reservas</label><input id="m-nome" class="entrada" v-model="nome" required maxlength="80"></div>
                    <div class="campo"><label for="m-ramal">Ramal</label><input id="m-ramal" class="entrada" v-model="ramal" maxlength="20" inputmode="tel"></div>
                    <div><button class="botao">Salvar dados</button></div>
                </form>
                <div v-for="(nomes, curso) in cursos" :key="curso" class="conta-curso">
                    <h3>{{ curso }}</h3>
                    <ul class="marcadores"><li v-for="n in nomes" :key="n">{{ n }}</li></ul>
                </div>
            </div></section>
            <section class="bloco"><div class="bloco-corpo formulario">
                <h2 v-if="!usuario.trocar_senha">Trocar senha</h2>
                <p v-if="usuario.trocar_senha" class="alerta atencao"><Icone nome="chave"/>Você está com uma senha temporária. Escolha a sua para continuar.</p>
                <form class="formulario" @submit.prevent="salvar">
                    <div class="campo"><label for="s-atual">{{ usuario.trocar_senha ? 'Senha temporária' : 'Senha atual' }}</label>
                        <CampoSenha id="s-atual" v-model="atual" autocomplete="current-password" required/></div>
                    <div class="campo"><label for="s-nova">Nova senha</label>
                        <CampoSenha id="s-nova" v-model="nova" autocomplete="new-password" required/>
                        <Criterios :senha="nova"/></div>
                    <div class="campo"><label for="s-rep">Repita a nova senha</label>
                        <CampoSenha id="s-rep" v-model="repetida" autocomplete="new-password" required/></div>
                    <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}</p>
                    <div><button class="botao primario" :disabled="enviando">Salvar senha</button></div>
                </form>
            </div></section>
        </div>
    </div>`,
};

const chaveCurso = 'sala_curso';

export const Aulas = {
    components: { Icone, Marca, Vazio },
    data: () => ({ data: semDomingo(hoje()), dados: null, curso: localStorage.getItem(chaveCurso) || '', busca: '', erro: '' }),
    computed: {
        logado: () => !!sessao.token,
        semana() {
            const segunda = segundaDe(this.data);
            return [0, 1, 2, 3, 4, 5].map((i) => somarDias(segunda, i));
        },
        aulas() {
            const t = this.busca.trim().toLowerCase();
            return (this.dados?.aulas ?? []).filter((a) => (!this.curso || a.curso === this.curso)
                && (!t || [a.disciplina, a.curso, a.professor, a.observacao, a.laboratorio, a.andar].join(' ').toLowerCase().includes(t)));
        },
        horarios() {
            const hojeMesmo = this.dados && this.dados.data === this.dados.hoje;
            let proximoMarcado = false;
            return (this.dados?.periodos ?? [])
                .map((p) => ({ ...p, aulas: this.aulas.filter((a) => a.id_periodo === p.id) }))
                .filter((p) => p.aulas.length)
                .map((p) => {
                    let quando = '';
                    if (hojeMesmo) {
                        if (p.fim <= this.dados.agora) quando = 'encerrada';
                        else if (p.inicio <= this.dados.agora) quando = 'agora';
                        else if (!proximoMarcado) { quando = 'proxima'; proximoMarcado = true; }
                    }
                    return { ...p, quando };
                });
        },
    },
    watch: {
        data: 'carregar',
        curso(c) { localStorage.setItem(chaveCurso, c); },
    },
    created() { this.carregar(); },
    methods: {
        dataLonga, diaSemana, hoje, classePiso,
        numero: (d) => paraData(d).getDate(),
        piso(aula) { return classePiso(this.dados.andares.find((a) => a.id === aula.id_andar)); },
        mudarSemana(passo) { this.data = somarDias(segundaDe(this.data), passo * 7); },
        async carregar() {
            const data = this.data;
            this.erro = '';
            try {
                const d = await api('GET', `/publico/aulas?data=${data}`);
                if (data !== this.data) return;
                this.dados = d;
                if (this.curso && !d.cursos.includes(this.curso)) this.curso = '';
            } catch (e) {
                this.erro = e.message;
            }
        },
    },
    template: `
    <div>
        <header class="topo">
            <router-link to="/aulas" class="topo-marca"><Marca claro/></router-link>
            <div class="topo-acoes">
                <router-link class="topo-botao" to="/como-funciona" aria-label="Como funciona"><Icone nome="ajuda"/><span class="rotulo-ajuda">Ajuda</span></router-link>
                <router-link class="topo-botao entrar" :to="logado ? '/' : '/entrar'">{{ logado ? 'Voltar' : 'Entrar' }}</router-link>
            </div>
        </header>
        <main class="pagina estreita">
            <div class="titulo-pagina">
                <div>
                    <h1>Aulas no laboratório</h1>
                    <p v-if="dados">{{ dataLonga(data) }}</p>
                </div>
            </div>

            <div class="semana-dias">
                <button type="button" aria-label="Semana anterior" @click="mudarSemana(-1)"><Icone nome="esquerda"/></button>
                <ul>
                    <li v-for="d in semana" :key="d">
                        <button type="button" :class="{ hoje: d === hoje() }" :aria-pressed="d === data" @click="data = d">
                            {{ diaSemana(d) }}<strong class="num">{{ numero(d) }}</strong>
                        </button>
                    </li>
                </ul>
                <button type="button" aria-label="Próxima semana" @click="mudarSemana(1)"><Icone nome="direita"/></button>
            </div>

            <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}</p>
            <div v-else-if="!dados" class="esqueleto" style="height: 260px"></div>
            <template v-else>
                <select class="entrada curso-lista" v-model="curso" aria-label="Seu curso">
                    <option value="">Todos os cursos</option>
                    <option v-for="c in dados.cursos" :key="c" :value="c">{{ c }}</option>
                </select>
                <div class="cursos" role="group" aria-label="Seu curso">
                    <button type="button" :aria-pressed="!curso" @click="curso = ''">Todos os cursos</button>
                    <button v-for="c in dados.cursos" :key="c" type="button" :aria-pressed="curso === c" @click="curso = c">{{ c }}</button>
                </div>
                <div class="busca"><Icone nome="busca"/><input type="search" class="entrada" v-model="busca" aria-label="Buscar aula" placeholder="Buscar aula, professor ou sala"></div>

                <section v-for="h in horarios" :key="h.id" class="horario">
                    <h2 class="num">{{ h.inicio }} às {{ h.fim }} <small>{{ h.codigo }}</small>
                        <span v-if="h.quando === 'agora'" class="etiqueta destaque">Agora</span>
                        <span v-else-if="h.quando === 'proxima'" class="etiqueta pendente">A seguir</span>
                        <span v-else-if="h.quando === 'encerrada'" class="etiqueta cancelada">Encerrada</span>
                    </h2>
                    <ul>
                        <li v-for="(a, i) in h.aulas" :key="i" class="bloco aula" :class="piso(a)">
                            <div class="aula-texto">
                                <h3>{{ a.disciplina || a.observacao }}</h3>
                                <p v-if="a.disciplina && a.observacao">{{ a.observacao }}</p>
                                <p>{{ a.professor }}</p>
                            </div>
                            <div class="aula-sala"><strong>{{ a.laboratorio }}</strong><span>{{ a.andar }}</span></div>
                        </li>
                    </ul>
                </section>

                <div v-if="!horarios.length" class="bloco">
                    <Vazio :titulo="busca ? 'Nada encontrado' : 'Nenhuma aula em laboratório neste dia'">
                        <p v-if="busca">Tente outra palavra ou outro dia.</p>
                        <p v-else-if="curso">Não há reserva de {{ curso }} neste dia.</p>
                        <p v-else>Escolha outro dia da semana acima.</p>
                        <button v-if="curso" type="button" class="botao" @click="curso = ''">Ver todos os cursos</button>
                    </Vazio>
                </div>
            </template>
        </main>
    </div>`,
};
