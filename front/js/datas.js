// Datas 'AAAA-MM-DD' sempre tratadas no fuso local.
// (new Date('2026-12-14') seria lido como UTC e mostraria o dia anterior.)

export function paraData(iso) {
    const [a, m, d] = iso.split('-').map(Number);
    return new Date(a, m - 1, d);
}

export function paraIso(data) {
    const dois = (n) => String(n).padStart(2, '0');
    return `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`;
}

export const hoje = () => paraIso(new Date());

export function somarDias(iso, dias) {
    const d = paraData(iso);
    d.setDate(d.getDate() + dias);
    return paraIso(d);
}

/** Não há aula no domingo: passa para a segunda seguinte. */
export const semDomingo = (iso) => (paraData(iso).getDay() === 0 ? somarDias(iso, 1) : iso);

export function segundaDe(iso) {
    const dia = paraData(iso).getDay(); // 0 = domingo
    return somarDias(iso, dia === 0 ? 1 : 1 - dia);
}

const formatar = (opcoes) => {
    const f = new Intl.DateTimeFormat('pt-BR', opcoes);
    return (iso) => f.format(paraData(iso));
};
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

export const dataCurta = formatar({ day: '2-digit', month: '2-digit' });
export const dataCompleta = formatar({ day: '2-digit', month: '2-digit', year: 'numeric' });
const longa = formatar({ weekday: 'long', day: 'numeric', month: 'long' });
export const dataLonga = (iso) => maiuscula(longa(iso));
const semana = formatar({ weekday: 'short' });
export const diaSemana = (iso) => maiuscula(semana(iso).replace('.', ''));
const semanaLonga = formatar({ weekday: 'long' });
export const diaSemanaLongo = (iso) => semanaLonga(iso);
