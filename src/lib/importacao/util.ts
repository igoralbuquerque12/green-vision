// Funções pequenas de apoio: texto, números e datas.

/** Minúsculas, sem acento, espaços simples. "Temperatura (℃)" -> "temperatura (c)". */
export function normalizar(texto: string): string {
  return texto
    .replace(/℃/g, "c")
    .replace(/°\s*c/gi, "c")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Só letras e números: "Udc-1(V)" -> "udc1v". Usado para reconhecer colunas. */
export function chaveCompacta(texto: string): string {
  return normalizar(texto).replace(/[^a-z0-9]/g, "");
}

/** Espaços extras removidos (para nomes de usina, inversor etc.). */
export function limparNome(texto: string): string {
  return texto.replace(/\s+/g, " ").trim();
}

const VALORES_VAZIOS = new Set(["", "=na()", "#n/a", "n/a", "na", "--", "-", "null", "nan", "#valor!", "#value!"]);

export type NumeroLido = { ok: true; valor: number | null } | { ok: false };

/** Lê um número escrito com ponto ou vírgula decimal. Vazio/"=NA()"/"--" viram null. */
export function lerNumero(bruto: string | undefined): NumeroLido {
  if (bruto === undefined) return { ok: true, valor: null };
  let s = bruto.replace(/[\s ]/g, "");
  if (VALORES_VAZIOS.has(s.toLowerCase())) return { ok: true, valor: null };
  const temVirgula = s.includes(",");
  const temPonto = s.includes(".");
  if (temVirgula && temPonto) {
    // O separador que aparece por último é o decimal.
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (temVirgula) {
    const partes = s.split(",");
    s = partes.length === 2 ? partes.join(".") : partes.join("");
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return { ok: false };
  const valor = Number(s);
  return Number.isFinite(valor) ? { ok: true, valor } : { ok: false };
}

/** Monta uma data a partir de componentes no horário local com deslocamento (minutos em relação ao UTC). */
export function montarData(
  ano: number,
  mes: number,
  dia: number,
  hora: number,
  minuto: number,
  segundo: number,
  deslocamentoMin: number,
): Date | null {
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || hora > 23 || minuto > 59 || segundo > 59) return null;
  if (ano < 1990 || ano > 2100) return null;
  const local = Date.UTC(ano, mes - 1, dia, hora, minuto, segundo);
  const conferencia = new Date(local);
  if (conferencia.getUTCDate() !== dia || conferencia.getUTCMonth() !== mes - 1) return null; // ex.: 31/02
  return new Date(local - deslocamentoMin * 60 * 1000);
}

export const BRASILIA_MIN = -180;

/**
 * Data/hora do portal do inversor. Aceita:
 *  "2026-03-10 00:30", "2026-03-10 00:30:00", "2026-03-10T00:30",
 *  "10/03/2026 00:30" (dia/mês/ano). Sem fuso = horário de Brasília.
 */
export function lerDataHoraPortal(bruto: string): Date | null {
  const s = bruto.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) {
    return montarData(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0), BRASILIA_MIN);
  }
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) {
    return montarData(+m[3], +m[2], +m[1], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0), BRASILIA_MIN);
  }
  return null;
}

/** "AAAA-MM-DD HH:mm:ss" a partir de um número de data do Excel (sem mexer com fuso). */
export function dataExcelParaTexto(serial: number, sistema1904 = false): string {
  let dias = Math.floor(serial);
  let segundos = Math.round((serial - dias) * 86400);
  if (segundos >= 86400) {
    dias += 1;
    segundos -= 86400;
  }
  const epoca = sistema1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const d = new Date(epoca + dias * 86400000 + segundos * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}

/** Formata um número para mensagens: 504.5 -> "504,5". */
export function fmt(valor: number, casas = 1): string {
  return valor.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

/** Data no padrão brasileiro, horário de Brasília. */
export function fmtData(d: Date, comHora = false): string {
  return d.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(comHora ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export function plural(n: number, singular: string, pluralTexto: string): string {
  return `${n.toLocaleString("pt-BR")} ${n === 1 ? singular : pluralTexto}`;
}

/** Junta nomes: "A, B e C". */
export function juntar(itens: string[]): string {
  if (itens.length <= 1) return itens.join("");
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}
