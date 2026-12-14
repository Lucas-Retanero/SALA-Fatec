// Chamadas à API e sessão do usuário.

export const sessao = Vue.reactive({
    token: localStorage.getItem('sala_token') || '',
    usuario: null,
    avisos: { nao_lidas: 0, pendentes: 0, itens: [] },
});

export const ehAdmin = () => ['Admin', 'AdminMaster'].includes(sessao.usuario?.perfil);

export function entrar(token, usuario) {
    sessao.token = token;
    sessao.usuario = usuario;
    localStorage.setItem('sala_token', token);
}

export function sair() {
    sessao.token = '';
    sessao.usuario = null;
    sessao.avisos = { nao_lidas: 0, pendentes: 0, itens: [] };
    localStorage.removeItem('sala_token');
}

export class ErroApi extends Error {
    constructor(status, dados) {
        super(dados?.erro || 'Não foi possível completar a ação.');
        this.status = status;
        this.dados = dados || {};
    }
}

async function pedir(metodo, rota, corpo) {
    const headers = {};
    if (corpo !== undefined) headers['Content-Type'] = 'application/json';
    if (sessao.token) headers.Authorization = `Bearer ${sessao.token}`;
    try {
        return await fetch(`api${rota}`, {
            method: metodo,
            headers,
            body: corpo === undefined ? undefined : JSON.stringify(corpo),
        });
    } catch {
        throw new ErroApi(0, { erro: 'Sem conexão com o servidor. Verifique a rede e tente de novo.' });
    }
}

async function conferir(resposta) {
    if (resposta.ok) return;
    const dados = await resposta.json().catch(() => null);
    if (resposta.status === 401 && sessao.token) {
        sair();
        location.hash = '#/entrar';
    }
    if (resposta.status === 403 && dados?.trocar_senha) location.hash = '#/conta';
    throw new ErroApi(resposta.status, dados);
}

export async function api(metodo, rota, corpo) {
    const resposta = await pedir(metodo, rota, corpo);
    await conferir(resposta);
    return resposta.json();
}

export async function baixar(rota, nome) {
    const resposta = await pedir('GET', rota);
    await conferir(resposta);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await resposta.blob());
    link.download = nome;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export async function atualizarAvisos() {
    if (!sessao.token || sessao.usuario?.trocar_senha) return;
    try {
        sessao.avisos = await api('GET', '/notificacoes');
    } catch {
        // O sino não é essencial: a próxima navegação tenta de novo.
    }
}
