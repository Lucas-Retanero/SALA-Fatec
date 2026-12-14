// Primeira tela de quem chega sem login: a aula de agora e os caminhos de
// aluno e de professor.
import { api } from '../api.js';
import { dataLonga, hoje, semDomingo } from '../datas.js';
import { Icone } from '../ui/componentes.js';
import { Marca, Predio, Assinatura, classePiso } from '../ui/sala.js';

const chaveCurso = 'sala_curso';

export const Portal = {
    components: { Icone, Marca, Predio, Assinatura },
    data: () => ({ dados: null, curso: localStorage.getItem(chaveCurso) || '', erro: '' }),
    computed: {
        ehHoje() { return this.dados?.data === this.dados?.hoje; },
        /** O horário que está acontecendo ou, se não houver, o próximo com aula. */
        atual() {
            const d = this.dados;
            if (!d) return null;
            const aulas = d.aulas.filter((a) => !this.curso || a.curso === this.curso);
            const p = d.periodos.find((x) => (!this.ehHoje || x.fim > d.agora) && aulas.some((a) => a.id_periodo === x.id));
            if (!p) return null;
            return { ...p, agora: this.ehHoje && p.inicio <= d.agora, aulas: aulas.filter((a) => a.id_periodo === p.id) };
        },
        quando() {
            if (!this.atual) return 'Aulas nos laboratórios';
            if (this.atual.agora) return 'Acontecendo agora';
            return this.ehHoje ? 'A seguir' : 'Próximo dia de aula';
        },
    },
    watch: {
        curso(c) { localStorage.setItem(chaveCurso, c); },
    },
    created() { this.carregar(); },
    methods: {
        dataLonga,
        piso(aula) { return classePiso(this.dados.andares.find((a) => a.id === aula.id_andar)); },
        async carregar() {
            this.erro = '';
            try {
                const d = await api('GET', `/publico/aulas?data=${semDomingo(hoje())}`);
                if (this.curso && !d.cursos.includes(this.curso)) this.curso = '';
                this.dados = d;
            } catch (e) {
                this.erro = e.message;
            }
        },
    },
    template: `
    <div class="portal">
        <div class="portal-capa">
            <header class="portal-topo">
                <router-link to="/" class="topo-marca"><Marca claro/></router-link>
                <nav aria-label="Principal">
                    <router-link to="/aulas">Aulas</router-link>
                    <router-link to="/como-funciona">Como funciona</router-link>
                    <router-link class="botao portal-entrar" to="/entrar">Entrar</router-link>
                </nav>
            </header>

            <main class="portal-heroi">
                <div class="portal-chamada">
                    <h1>Sua aula no laboratório, sem procurar de porta em porta.</h1>
                    <p>Alunos veem sala e horário sem senha. Professores escolhem uma sala livre e reservam em poucos toques.</p>
                    <div class="portal-acoes">
                        <router-link class="botao grande portal-entrar" to="/aulas"><Icone nome="busca"/>Sou aluno: ver as aulas</router-link>
                        <router-link class="botao grande portal-contorno" to="/entrar">Sou professor: entrar</router-link>
                    </div>
                </div>

                <section class="portal-quadro" aria-labelledby="quadro-titulo">
                    <header>
                        <div>
                            <h2 id="quadro-titulo">{{ quando }}</h2>
                            <p v-if="atual" class="num">{{ dataLonga(dados.data) }}, {{ atual.inicio }} às {{ atual.fim }}</p>
                        </div>
                        <select v-if="dados" class="entrada" v-model="curso" aria-label="Seu curso">
                            <option value="">Todos os cursos</option>
                            <option v-for="c in dados.cursos" :key="c" :value="c">{{ c }}</option>
                        </select>
                    </header>
                    <p v-if="erro" class="alerta erro" role="alert">{{ erro }}</p>
                    <div v-else-if="!dados" class="esqueleto" style="height: 180px"></div>
                    <ul v-else-if="atual">
                        <li v-for="(a, i) in atual.aulas.slice(0, 4)" :key="i" :class="piso(a)">
                            <div class="quadro-sala"><strong>{{ a.laboratorio }}</strong><span>{{ a.andar }}</span></div>
                            <div><h3>{{ a.disciplina || a.observacao }}</h3><p>{{ a.professor }}</p></div>
                        </li>
                    </ul>
                    <p v-else class="quadro-vazio">Nenhuma aula {{ curso ? 'de ' + curso + ' ' : '' }}em laboratório no resto do dia.</p>
                    <router-link class="quadro-mais" to="/aulas">Ver o dia e a semana inteira</router-link>
                </section>
            </main>
        </div>

        <section class="portal-predio">
            <div>
                <h2>Cada andar tem a sua cor</h2>
                <p>A mesma cor aparece na aula, na sala e na reserva. Procure por ela.</p>
            </div>
            <Predio/>
        </section>

        <div class="portal-resto">
            <section>
                <h2>Para quem estuda</h2>
                <ol class="portal-passos">
                    <li><strong>Escolha seu curso</strong><span>O sistema lembra da escolha neste aparelho.</span></li>
                    <li><strong>Veja sala e andar</strong><span>Só aparecem aulas já confirmadas.</span></li>
                    <li><strong>Vá direto</strong><span>Cada andar tem a sua cor.</span></li>
                </ol>
            </section>
            <section>
                <h2>Para quem dá aula</h2>
                <ol class="portal-passos">
                    <li><strong>Diga o dia e o horário</strong><span>Aparecem só as salas livres.</span></li>
                    <li><strong>Compare as salas</strong><span>Programas, equipamentos e a disposição das mesas.</span></li>
                    <li><strong>Reserve</strong><span>Uma data ou o semestre inteiro.</span></li>
                </ol>
                <p>Ainda não tem acesso? <router-link to="/entrar">Peça à coordenação</router-link>.</p>
            </section>
        </div>
        <footer class="portal-pe"><Assinatura/><span>Fatec SALA, reserva de laboratórios. Projeto acadêmico.</span></footer>
    </div>`,
};
