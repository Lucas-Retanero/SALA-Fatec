// Reservar em três passos: quando, do que precisa, qual sala.
import { api } from '../api.js';
import { dataLonga, diaSemana, hoje, paraData, semDomingo, somarDias } from '../datas.js';
import { Icone, Vazio } from '../ui/componentes.js';
import { JanelaReservar, PROJECAO, chaveSlot } from '../ui/reserva.js';
import { PlantaSala, classePiso } from '../ui/sala.js';

export const Reservar = {
    components: { Icone, Vazio, JanelaReservar, PlantaSala },
    data() {
        return {
            dia: semDomingo(this.$route.query.dia || hoje()), grade: null, andares: [], escolhidos: [],
            software: 0, equipamento: 0, lugares: '', comPc: false, tela: '', andar: 0,
            confirmando: null, erro: '', PROJECAO,
        };
    },
    computed: {
        dias() {
            const lista = [];
            for (let d = semDomingo(hoje()); lista.length < 12; d = semDomingo(somarDias(d, 1))) lista.push(d);
            return lista;
        },
        periodos() { return this.grade?.periodos ?? []; },
        turnos() {
            return [['Manhã', '00:00', '12:00'], ['Tarde', '12:00', '18:00'], ['Noite', '18:00', '24:00']]
                .map(([nome, de, ate]) => ({ nome, periodos: this.periodos.filter((p) => p.inicio >= de && p.inicio < ate) }))
                .filter((t) => t.periodos.length);
        },
        softwares() { return this.unicos('softwares'); },
        equipamentos() { return this.unicos('equipamentos'); },
        atendem() {
            return (this.grade?.laboratorios ?? []).filter((l) => !l.manutencao
                && (!this.lugares || l.capacidade >= this.lugares)
                && (!this.comPc || l.computadores > 0)
                && (!this.andar || l.id_andar === this.andar)
                && (!this.tela || l.projecao === this.tela || l.projecao === 'ambos')
                && (!this.software || l.softwares.some((s) => s.id === this.software))
                && (!this.equipamento || l.equipamentos.some((e) => e.id === this.equipamento)));
        },
        /** Cada sala com os horários dela que ainda dá para pegar neste dia. */
        salas() {
            return this.atendem.map((lab) => ({ lab, livres: this.periodos.filter((p) => this.livre(lab, p)) }));
        },
        disponiveis() {
            return this.salas.filter((s) => (this.escolhidos.length
                ? this.escolhidos.every((id) => s.livres.some((p) => p.id === id))
                : s.livres.length));
        },
        ocupadas() { return this.salas.filter((s) => !this.disponiveis.includes(s)); },
        filtrando() { return !!(this.software || this.equipamento || this.lugares || this.comPc || this.tela || this.andar); },
    },
    watch: {
        dia() { this.escolhidos = []; this.carregar(); },
    },
    created() { this.carregar(); },
    methods: {
        dataLonga, diaSemana, hoje,
        numero: (d) => paraData(d).getDate(),
        unicos(campo) {
            const mapa = new Map();
            for (const l of this.grade?.laboratorios ?? []) for (const i of l[campo]) mapa.set(i.id, i.nome);
            return [...mapa].sort((a, b) => a[1].localeCompare(b[1]));
        },
        piso(lab) { return classePiso(this.andares.find((a) => a.id === lab.id_andar)); },
        livre(lab, p) {
            return !lab.restrita && !this.grade.bloqueio && !p.encerrado
                && !this.grade.ocupacoes.some((o) => o.id_laboratorio === lab.id && o.id_periodo === p.id);
        },
        alternar(id) {
            const i = this.escolhidos.indexOf(id);
            if (i >= 0) this.escolhidos.splice(i, 1);
            else this.escolhidos.push(id);
        },
        limpar() { this.software = this.equipamento = 0; this.lugares = ''; this.comPc = false;
            this.tela = '';
            this.andar = 0; },
        async carregar() {
            const dia = this.dia;
            this.erro = '';
            try {
                const [grade, andares] = await Promise.all([api('GET', `/grade?data=${dia}`), api('GET', '/andares')]);
                if (dia !== this.dia) return;
                this.grade = grade;
                this.andares = andares;
            } catch (e) {
                this.erro = e.message;
            }
        },
        reservar(lab, ids) {
            this.confirmando = this.periodos.filter((p) => ids.includes(p.id)).map((p) => ({
                chave: chaveSlot(lab.id, this.dia, p.id), data: this.dia,
                id_laboratorio: lab.id, laboratorio: lab.nome,
                id_periodo: p.id, periodo: p.codigo, inicio: p.inicio, fim: p.fim,
            }));
        },
        feito() {
            this.confirmando = null;
            this.$router.push('/reservas');
        },
    },
    template: `
    <div class="pagina">
        <div class="titulo-pagina">
            <div>
                <h1>Reservar laboratório</h1>
                <p>Escolha quando vai ser a aula. Mostramos as salas livres.</p>
            </div>
            <router-link class="botao" to="/calendario"><Icone nome="calendario"/>Ver grade do dia</router-link>
        </div>

        <section class="bloco escolha">
            <div>
                <h2>Que dia?</h2>
                <div class="dias">
                    <button v-for="d in dias" :key="d" type="button" :aria-pressed="d === dia" @click="dia = d">
                        {{ d === hoje() ? 'Hoje' : diaSemana(d) }}<strong class="num">{{ numero(d) }}</strong>
                    </button>
                    <label class="outra-data">Outra data<input type="date" class="entrada" v-model.lazy="dia" :min="hoje()"></label>
                </div>
            </div>
            <div>
                <h2>Que horário? <small>pode marcar mais de um</small></h2>
                <div class="turnos">
                    <div v-for="t in turnos" :key="t.nome" role="group" :aria-label="t.nome">
                        <h3>{{ t.nome }}</h3>
                        <div class="horas">
                            <button v-for="p in t.periodos" :key="p.id" type="button" :disabled="p.encerrado || !!grade.bloqueio"
                                    :aria-pressed="escolhidos.includes(p.id)" @click="alternar(p.id)">
                                <strong>{{ p.codigo }}</strong><span class="num">{{ p.inicio }} – {{ p.fim }}</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
            <div>
                <h2>Do que a aula precisa? <small>opcional</small></h2>
                <div class="precisa">
                    <select class="entrada" v-model="andar" aria-label="Andar"><option :value="0">Qualquer andar</option>
                        <option v-for="a in andares" :key="a.id" :value="a.id">{{ a.nome }}</option></select>
                    <select class="entrada" v-model="software" aria-label="Programa"><option :value="0">Qualquer programa</option>
                        <option v-for="[id, nome] in softwares" :key="id" :value="id">{{ nome }}</option></select>
                    <select class="entrada" v-model="equipamento" aria-label="Equipamento"><option :value="0">Qualquer equipamento</option>
                        <option v-for="[id, nome] in equipamentos" :key="id" :value="id">{{ nome }}</option></select>
                    <select class="entrada" v-model="tela" aria-label="Espelhamento"><option value="">Projetor ou TV, tanto faz</option>
                        <option value="projetor">Precisa de projetor</option><option value="tv">Precisa de TV</option></select>
                    <input type="number" class="entrada" v-model.number="lugares" min="1" max="500" placeholder="Mínimo de lugares" aria-label="Mínimo de lugares">
                    <label class="marcar"><input type="checkbox" v-model="comPc"><span>Com computadores</span></label>
                    <button v-if="filtrando" type="button" class="botao liso pequeno" @click="limpar">Limpar filtros</button>
                </div>
            </div>
        </section>

        <p v-if="erro" class="alerta erro" role="alert"><Icone nome="alerta"/>{{ erro }}
            <button type="button" class="botao pequeno" @click="carregar">Tentar de novo</button></p>
        <div v-else-if="!grade" class="esqueleto" style="height: 300px"></div>
        <template v-else>
            <p v-if="grade.bloqueio" class="alerta atencao"><Icone nome="calendario"/>Sem reservas neste dia: {{ grade.bloqueio }}.</p>
            <section class="secao">
                <h2 aria-live="polite">{{ disponiveis.length === 1 ? '1 sala livre' : disponiveis.length + ' salas livres' }} em {{ dataLonga(dia).toLowerCase() }}</h2>
                <Vazio v-if="!disponiveis.length" titulo="Nenhuma sala livre assim">
                    <p>Tente outro horário, outro dia ou menos filtros.</p>
                    <button v-if="filtrando" type="button" class="botao" @click="limpar">Limpar filtros</button>
                </Vazio>
                <ul v-else class="opcoes-sala">
                    <li v-for="s in disponiveis" :key="s.lab.id" class="bloco opcao-sala" :class="piso(s.lab)">
                        <div class="opcao-planta">
                            <img v-if="s.lab.foto" class="opcao-foto" :src="'api/fotos/' + s.lab.id + '?v=' + s.lab.foto" :alt="'Foto: ' + s.lab.nome" loading="lazy">
                            <PlantaSala v-else :lab="s.lab"/>
                        </div>
                        <div class="opcao-texto">
                            <span class="andar-tag"><i></i>{{ s.lab.andar }}</span>
                            <h3>{{ s.lab.nome }}</h3>
                            <p class="opcao-numeros"><template v-if="s.lab.capacidade">{{ s.lab.capacidade }} lugares, </template>{{ s.lab.computadores }} computadores, {{ s.lab.projecao === 'tv' ? 'TV' : s.lab.projecao === 'ambos' ? 'projetor e TV' : PROJECAO[s.lab.projecao].toLowerCase() }}</p>
                            <ul v-if="s.lab.softwares.length || s.lab.equipamentos.length" class="marcadores">
                                <li v-for="x in s.lab.softwares" :key="'s' + x.id">{{ x.nome }}</li>
                                <li v-for="x in s.lab.equipamentos" :key="'e' + x.id">{{ x.quantidade }}× {{ x.nome }}</li>
                            </ul>
                        </div>
                        <div class="opcao-acao">
                            <template v-if="escolhidos.length">
                                <button type="button" class="botao primario" @click="reservar(s.lab, escolhidos)">Reservar esta sala</button>
                            </template>
                            <template v-else>
                                <span class="dica">Livre em, toque para reservar:</span>
                                <div class="opcao-horas">
                                    <button v-for="p in s.livres" :key="p.id" type="button" class="botao pequeno contorno num" @click="reservar(s.lab, [p.id])">{{ p.codigo }} · {{ p.inicio }}</button>
                                </div>
                            </template>
                            <router-link :to="'/laboratorios/' + s.lab.id">Ver a semana desta sala</router-link>
                        </div>
                    </li>
                </ul>
            </section>
            <p v-if="ocupadas.length && !grade.bloqueio" class="dica">
                Sem vaga nesse horário: {{ ocupadas.map((s) => s.lab.nome).join(', ') }}.
            </p>
        </template>

        <JanelaReservar v-if="confirmando" :slots="confirmando" :regras="grade.regras" @fechar="confirmando = null" @feito="feito"/>
    </div>`,
};
