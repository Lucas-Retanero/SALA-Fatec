import { Icone } from './componentes.js';

// Os mesmos critérios de Auth::validarSenha, no servidor.
export const CRITERIOS = [
    ['Pelo menos 8 caracteres', (s) => [...s].length >= 8],
    ['Uma letra maiúscula', (s) => /\p{Lu}/u.test(s)],
    ['Uma letra minúscula', (s) => /\p{Ll}/u.test(s)],
    ['Um número', (s) => /\d/.test(s)],
    ['Um caractere especial (! @ # - _ …)', (s) => /[^\p{L}\p{N}\s]/u.test(s)],
];

export const senhaForte = (s) => CRITERIOS.every(([, cumpre]) => cumpre(s));

/** Campo de senha com o botão de ver. */
export const CampoSenha = {
    components: { Icone },
    inheritAttrs: false,
    props: { modelValue: String },
    emits: ['update:modelValue'],
    data: () => ({ ver: false }),
    template: `
        <div class="campo-senha">
            <input v-bind="$attrs" :type="ver ? 'text' : 'password'" class="entrada" :value="modelValue"
                @input="$emit('update:modelValue', $event.target.value)" autocapitalize="off" spellcheck="false">
            <button type="button" class="olho" :aria-label="ver ? 'Esconder senha' : 'Mostrar senha'"
                :title="ver ? 'Esconder senha' : 'Mostrar senha'" @click="ver = !ver"><Icone :nome="ver ? 'olhoFechado' : 'olho'"/></button>
        </div>`,
};

/** Lista que vai marcando o que a senha digitada já cumpre. */
export const Criterios = {
    components: { Icone },
    props: { senha: String },
    computed: {
        itens() { return CRITERIOS.map(([texto, cumpre]) => ({ texto, ok: cumpre(this.senha) })); },
    },
    template: `
        <ul class="criterios" aria-label="A senha precisa ter">
            <li v-for="i in itens" :key="i.texto" :class="{ ok: i.ok }">
                <Icone :nome="i.ok ? 'certo' : 'fechar'"/>{{ i.texto }}<span class="so-leitor">{{ i.ok ? ': ok' : ': falta' }}</span>
            </li>
        </ul>`,
};
