/**
 * Os dias úteis de um mês (13/10/2026, para a Jornada das premissas dos cenários analíticos): de segunda a sexta,
 * menos os feriados nacionais. Carnaval e Corpus Christi são pontos facultativos e contam como dias úteis (decisão do
 * usuário); os feriados estaduais e municipais e as paradas da fábrica se acertam na própria premissa, que se edita.
 */

/** O domingo de Páscoa do ano (algoritmo de Meeus/Jones/Butcher), no calendário gregoriano. */
export function pascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}

/**
 * Os feriados nacionais do ano, como "MM-DD": Confraternização Universal, Sexta-Feira Santa (dois dias antes da
 * Páscoa), Tiradentes, Dia do Trabalho, Independência, Nossa Senhora Aparecida, Finados, Proclamação da República,
 * Dia Nacional de Zumbi e da Consciência Negra (nacional desde 2024) e Natal.
 */
export function feriadosNacionais(ano: number): Set<string> {
  const sexta = new Date(pascoa(ano).getTime() - 2 * 86_400_000);
  const mmdd = (d: Date) => `${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  const fixos = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "12-25"];
  if (ano >= 2024) fixos.push("11-20");
  return new Set([...fixos, mmdd(sexta)]);
}

/** Os dias úteis do mês (1 a 12): de segunda a sexta, menos os feriados nacionais. */
export function diasUteis(ano: number, mes: number): number {
  const feriados = feriadosNacionais(ano);
  const dias = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  let n = 0;
  for (let d = 1; d <= dias; d++) {
    const dia = new Date(Date.UTC(ano, mes - 1, d));
    const semana = dia.getUTCDay();
    if (semana === 0 || semana === 6) continue;
    if (feriados.has(`${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`)) continue;
    n++;
  }
  return n;
}

/**
 * Os dias da Jornada (28/12/2026, pedido do Adão: o calendário do mês no lugar do número de dias, nas Premissas da Matriz, da Filial e de
 * Serviços). A Jornada de cada mês (de cada unidade e venda) é a premissa DIAS_UTEIS (a quantidade de dias, que entra no cálculo) e a
 * DIAS_DA_JORNADA (os dias marcados no calendário, numa máscara: o bit d − 1 de cada dia d).
 */
export const DIAS_DA_JORNADA = "DIAS_DA_JORNADA";

/** O último dia do mês (1 a 12). */
export const ultimoDiaDoMes = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
const semanaDoDia = (ano: number, mes: number, dia: number) => new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay();
const mmdd = (mes: number, dia: number) => `${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;

/** Os feriados nacionais do mês, dia a dia. */
export function feriadosDoMes(ano: number, mes: number): number[] {
  const feriados = feriadosNacionais(ano);
  return Array.from({ length: ultimoDiaDoMes(ano, mes) }, (_, i) => i + 1).filter((d) => feriados.has(mmdd(mes, d)));
}

/** Os dias úteis do mês, dia a dia: de segunda a sexta, menos os feriados nacionais (o padrão da Jornada). */
export function diasUteisDoMes(ano: number, mes: number): number[] {
  const feriados = new Set(feriadosDoMes(ano, mes));
  return Array.from({ length: ultimoDiaDoMes(ano, mes) }, (_, i) => i + 1).filter((d) => {
    const semana = semanaDoDia(ano, mes, d);
    return semana !== 0 && semana !== 6 && !feriados.has(d);
  });
}

/** A máscara dos dias (o bit d − 1 de cada dia d). */
export const mascaraDosDias = (dias: Iterable<number>) => [...new Set(dias)].reduce((m, d) => m + 2 ** (d - 1), 0);
/** Os dias de uma máscara, até o último dia do mês. */
export const diasDaMascara = (mascara: number, ultimo: number) => Array.from({ length: ultimo }, (_, i) => i + 1).filter((d) => Math.floor(mascara / 2 ** (d - 1)) % 2 === 1);

/**
 * Os dias da Jornada de um mês: sem a quantidade gravada, os dias úteis do calendário (o padrão); com ela, os dias marcados no calendário
 * (a máscara) quando são a mesma quantidade. Sem a máscara, ou com outra quantidade (os cenários gravados antes do calendário, a importação,
 * o Reajustar Marcados), o SIG preenche os dias úteis na ordem até completar a quantidade gravada; passando deles, os sábados e, depois,
 * os outros dias, na ordem.
 */
export function diasDaJornada(ano: number, mes: number, quantidade?: number | null, mascara?: number | null): number[] {
  const uteis = diasUteisDoMes(ano, mes);
  if (quantidade === undefined || quantidade === null) return uteis;
  const ultimo = ultimoDiaDoMes(ano, mes);
  const n = Math.max(0, Math.min(ultimo, Math.round(quantidade)));
  if (mascara !== undefined && mascara !== null) {
    const marcados = diasDaMascara(mascara, ultimo);
    if (marcados.length === n) return marcados;
  }
  const todos = Array.from({ length: ultimo }, (_, i) => i + 1);
  const sabados = todos.filter((d) => !uteis.includes(d) && semanaDoDia(ano, mes, d) === 6);
  const outros = todos.filter((d) => !uteis.includes(d) && !sabados.includes(d));
  return [...uteis, ...sabados, ...outros].slice(0, n).sort((a, b) => a - b);
}
