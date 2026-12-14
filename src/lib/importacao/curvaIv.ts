// Arquivo de CURVA I-V exportado pelo traçador Solmetric PVA (Fluke).
// Um arquivo = um teste de uma string: cabeçalho "chave,valor" + ~500 pontos.
import { REGRAS } from "@/lib/regras";
import { ErroEtapa } from "./erros";
import type { Tabela } from "./leitura";
import { BRASILIA_MIN, chaveCompacta, fmt, lerNumero, limparNome, montarData, normalizar, plural } from "./util";

/** O arquivo é de curva I-V? (primeiras linhas) */
export function ehCurvaIv(tabela: Tabela): boolean {
  const primeiras = tabela.slice(0, 5).map((l) => normalizar(l[0] ?? ""));
  if (primeiras.some((c) => c.startsWith("solmetric pva iv data"))) return true;
  // Sem a linha de título, mas com a estrutura típica.
  const chaves = new Set(tabela.slice(0, 80).map((l) => chaveCompacta(l[0] ?? "")));
  return chaves.has("arraylocation") && chaves.has("ivmeasurements");
}

type Grandeza = { medido: number | null; previsto: number | null };

export type DadosCurva = {
  usinaNome: string;
  inversorNumero: number;
  stringNumero: number;
  identificacaoOrigem: string;
  dataHora: Date;
  pmax: Grandeza;
  vmpp: Grandeza;
  impp: Grandeza;
  voc: Grandeza;
  isc: Grandeza;
  desempenhoPct: number | null;
  fatorForma: number | null;
  irradianciaWm2: number | null;
  temperaturaModuloC: number | null;
  temperaturaCelulaC: number | null;
  inclinacaoGraus: number | null;
  equipamento: string | null;
  latitude: number | null;
  longitude: number | null;
  qtdModulos: number | null;
  fabricanteModulo: string | null;
  modeloModulo: string | null;
  pontos: { tensaoV: number; correnteA: number; potenciaW: number }[];
  avisos: string[];
};

/** Nome amigável de cada campo do cabeçalho (para as mensagens). */
const NOMES: Record<string, string> = {
  measurementdate: "Measurement Date",
  measurementtime: "Measurement Time",
  arraylocation: "Array Location",
  projectfile: "Project File",
  pmax: "Pmax",
  vmpp: "Vmpp",
  impp: "Impp",
  voc: "Voc",
  isc: "Isc",
};

/** "Inv1-S1", "INVERSOR-01/STR-01", "Inv 1 - S 1" -> { inversor: 1, string: 1 } */
export function lerLocalizacao(texto: string): { inversor: number; string: number } | null {
  const s = normalizar(texto).replace(/"/g, "");
  const m = s.match(/inv(?:ersor|erter)?\s*[-_.]?\s*0*(\d+)\s*[-_/\\ .]*\s*s(?:tr(?:ing)?)?\s*[-_.]?\s*0*(\d+)\s*$/);
  if (!m) return null;
  const inversor = Number(m[1]);
  const str = Number(m[2]);
  if (!inversor || !str) return null;
  return { inversor, string: str };
}

/** Data "3/3/2025" (mês/dia/ano, padrão do equipamento) ou "2025-03-03". */
function lerDataCurva(texto: string): { ano: number; mes: number; dia: number } | null {
  const s = texto.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/);
  if (m) return { ano: +m[1], mes: +m[2], dia: +m[3] };
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const a = +m[1];
    const b = +m[2];
    // O equipamento grava mês/dia/ano. Se o 1º número passar de 12, só pode ser o dia.
    return a > 12 ? { ano: +m[3], mes: b, dia: a } : { ano: +m[3], mes: a, dia: b };
  }
  return null;
}

/** Hora "11:08:10 AM (GMT-3)" ou "14:08:10". Devolve também o fuso, se vier no texto. */
function lerHoraCurva(texto: string): { h: number; mi: number; s: number; deslocamentoMin: number | null } | null {
  let t = texto.trim();
  // Hora que o Excel transformou em data/hora ("1899-12-30 11:08:10")
  const excel = t.match(/^\d{4}-\d{2}-\d{2} (\d{2}:\d{2}:\d{2})$/);
  if (excel) t = excel[1];
  const m = t.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?\s*(?:\(\s*(?:gmt|utc)\s*([+-]\d{1,2})(?::?(\d{2}))?\s*\))?/i);
  if (!m) return null;
  let h = +m[1];
  const ampm = m[4]?.toLowerCase();
  if (ampm === "pm" && h < 12) h += 12;
  if (ampm === "am" && h === 12) h = 0;
  let deslocamentoMin: number | null = null;
  if (m[5] !== undefined) {
    const horas = +m[5];
    const minutos = m[6] ? +m[6] : 0;
    deslocamentoMin = horas * 60 + (horas < 0 || m[5].startsWith("-") ? -minutos : minutos);
  }
  return { h, mi: +m[2], s: m[3] ? +m[3] : 0, deslocamentoMin };
}

/** Etapas "Conferência das colunas" e "Validação dos dados" da curva I-V. */
export function interpretarCurvaIv(tabela: Tabela): DadosCurva {
  const avisos: string[] = [];

  // ---- Conferência: cabeçalho e seção de pontos ---------------------------
  const inicioPontos = tabela.findIndex((l) => chaveCompacta(l[0] ?? "") === "ivmeasurements");
  const cab = new Map<string, string[]>();
  const fimCabecalho = inicioPontos >= 0 ? inicioPontos : tabela.length;
  for (let i = 0; i < fimCabecalho; i++) {
    const l = tabela[i];
    const chave = chaveCompacta(l[0] ?? "");
    if (chave && !cab.has(chave)) cab.set(chave, l.slice(1).map((c) => c.trim()));
  }
  const faltando = ["measurementdate", "measurementtime", "arraylocation", "projectfile", "pmax", "vmpp", "impp", "voc", "isc"]
    .filter((k) => !cab.has(k) || !(cab.get(k)![0] ?? "").trim())
    .map((k) => `Campo "${NOMES[k]}" ausente ou vazio no cabeçalho.`);
  if (inicioPontos < 0) faltando.push('Não existe a seção "IV Measurements:", onde ficam os pontos da curva.');
  if (faltando.length) {
    throw new ErroEtapa(
      "colunas",
      "O arquivo de curva I-V está incompleto: faltam informações obrigatórias.",
      faltando,
      "Exporte o teste novamente pelo software do traçador (Solmetric PV Analyzer), sem editar o arquivo.",
    );
  }
  const texto = (k: string, pos = 0) => (cab.get(k)?.[pos] ?? "").trim();

  // ---- Validação dos dados ---------------------------------------------
  const erros: string[] = [];
  const numero = (k: string, nomeCampo: string, pos = 0): number | null => {
    const bruto = texto(k, pos);
    const r = lerNumero(bruto);
    if (!r.ok) {
      erros.push(`Campo "${nomeCampo}": o valor "${bruto}" não é um número.`);
      return null;
    }
    return r.valor;
  };

  // Usina
  const usinaNome = limparNome(texto("projectfile"));

  // Inversor e string
  const origem = texto("arraylocation").replace(/^"|"$/g, "");
  const loc = lerLocalizacao(origem);
  if (!loc) {
    throw new ErroEtapa(
      "dados",
      "Não foi possível saber de qual inversor e de qual string é este teste.",
      [`O campo "Array Location" contém "${origem}". O formato esperado é "Inv1-S1" (inversor 1, string 1).`],
      'No software do traçador, renomeie o local do teste no formato "Inv1-S1" e exporte o arquivo novamente.',
    );
  }

  // Data e hora
  const textoData = texto("measurementdate");
  const textoHora = texto("measurementtime");
  const d = lerDataCurva(textoData);
  const h = lerHoraCurva(textoHora);
  let dataHora: Date | null = null;
  if (!d) erros.push(`Campo "Measurement Date": "${textoData}" não é uma data válida (esperado mês/dia/ano, ex.: 3/3/2025).`);
  if (!h) erros.push(`Campo "Measurement Time": "${textoHora}" não é uma hora válida (esperado algo como 11:08:10 AM (GMT-3)).`);
  if (d && h) {
    let deslocamento = h.deslocamentoMin;
    if (deslocamento === null) {
      const fusoArquivo = lerNumero(texto("timezone"));
      if (fusoArquivo.ok && fusoArquivo.valor !== null) deslocamento = Math.round(fusoArquivo.valor * 60);
    }
    if (deslocamento === null) {
      deslocamento = BRASILIA_MIN;
      avisos.push("O arquivo não informa o fuso horário do teste. Foi considerado o horário de Brasília (GMT-3).");
    }
    dataHora = montarData(d.ano, d.mes, d.dia, h.h, h.mi, h.s, deslocamento);
    if (!dataHora) erros.push(`A data/hora do teste ("${textoData} ${textoHora}") não existe no calendário.`);
  }

  // Valores medidos (coluna 1) e previstos pelo modelo (coluna 2)
  const grandeza = (k: string): Grandeza => ({
    medido: numero(k, `${NOMES[k]} (medido)`, 0),
    previsto: numero(k, `${NOMES[k]} (previsto)`, 1),
  });
  const pmax = grandeza("pmax");
  const vmpp = grandeza("vmpp");
  const impp = grandeza("impp");
  const voc = grandeza("voc");
  const isc = grandeza("isc");
  for (const [k, g] of Object.entries({ pmax, vmpp, impp, voc, isc })) {
    if (g.medido !== null && g.medido < 0) erros.push(`Campo "${NOMES[k]}": valor medido negativo (${g.medido}).`);
  }

  const irradianciaWm2 = numero("irradiancewm2", "Irradiance (W/m^2)");
  const temperaturaModuloC = numero("temperaturethermocouple1degc", "Temperature Thermocouple 1 (Deg C)");
  const temperaturaCelulaC = numero("celltemperatureusedinmodeldegc", "Cell Temperature used in model (Deg C)");
  const inclinacaoGraus = numero("tiltfrompitchandrollabovedeg", "Tilt (from pitch and roll above) (Deg)");
  let desempenhoPct = numero("performancefactor", "Performance Factor (%)");
  const latitude = numero("latitude", "Latitude");
  const longitude = numero("longitude", "Longitude");
  const qtdModulosLido = numero("ofmodulesinstring", "# of Modules in String");

  // Pontos da curva
  const pontos: DadosCurva["pontos"] = [];
  let i = inicioPontos + 1;
  let colV = 0;
  let colA = 1;
  let colW = 2;
  // pula linhas vazias até o cabeçalho VOLTS,AMPS,WATTS (se houver)
  while (i < tabela.length && !tabela[i].some((c) => c.trim())) i++;
  if (i < tabela.length) {
    const nomes = tabela[i].map((c) => chaveCompacta(c));
    if (nomes.some((n) => n.startsWith("volt"))) {
      colV = nomes.findIndex((n) => n.startsWith("volt"));
      colA = nomes.findIndex((n) => n.startsWith("amp"));
      colW = nomes.findIndex((n) => n.startsWith("watt"));
      i++;
    }
  }
  const errosPontos: string[] = [];
  for (; i < tabela.length; i++) {
    const l = tabela[i];
    if (!l.some((c) => c.trim())) continue;
    const v = lerNumero(l[colV]);
    const a = colA >= 0 ? lerNumero(l[colA]) : ({ ok: false } as const);
    const w = colW >= 0 ? lerNumero(l[colW]) : ({ ok: true, valor: null } as const);
    if (!v.ok || !a.ok || !w.ok || v.valor === null || a.valor === null) {
      errosPontos.push(`Linha ${i + 1} (pontos da curva): "${l.filter(Boolean).join(", ")}" não são três números (tensão, corrente, potência).`);
      continue;
    }
    pontos.push({ tensaoV: v.valor, correnteA: a.valor, potenciaW: w.valor ?? v.valor * a.valor });
  }
  erros.push(...errosPontos);

  if (!usinaNome) erros.push('Campo "Project File" vazio: é ele que diz de qual usina é o teste.');

  if (erros.length) {
    throw new ErroEtapa(
      "dados",
      `Encontramos ${plural(erros.length, "valor inválido", "valores inválidos")} no arquivo de curva I-V. Nada foi gravado.`,
      erros,
      "Exporte o teste novamente pelo software do traçador, sem editar o arquivo, e envie de novo.",
    );
  }
  if (pontos.length < 10) {
    throw new ErroEtapa(
      "dados",
      pontos.length === 0
        ? 'O arquivo não traz os pontos da curva (a seção "IV Measurements" está vazia).'
        : `A curva tem só ${pontos.length} pontos; um teste válido tem centenas.`,
      undefined,
      "Refaça a exportação do teste no software do traçador. Se o teste foi interrompido, meça a string novamente.",
    );
  }

  // Cálculos
  if (desempenhoPct === null && pmax.medido !== null && pmax.previsto) {
    desempenhoPct = (pmax.medido / pmax.previsto) * 100;
  }
  const fatorForma =
    pmax.medido !== null && voc.medido && isc.medido ? pmax.medido / (voc.medido * isc.medido) : null;

  // Avisos de qualidade da medição
  if (irradianciaWm2 !== null && irradianciaWm2 < REGRAS.irradianciaMinima) {
    avisos.push(
      `Sol fraco no momento do teste (${fmt(irradianciaWm2, 0)} W/m²; o mínimo recomendado é ${REGRAS.irradianciaMinima} W/m²). O resultado pode não ser confiável: recomenda-se remedir com sol forte e estável.`,
    );
  }
  if (desempenhoPct !== null && desempenhoPct > REGRAS.desempenhoMaximoPlausivel) {
    avisos.push(
      `Desempenho acima de ${REGRAS.desempenhoMaximoPlausivel}% (${fmt(desempenhoPct, 1)}%), o que é improvável: o sol provavelmente variou durante o teste. Recomenda-se remedir.`,
    );
  }

  return {
    usinaNome,
    inversorNumero: loc.inversor,
    stringNumero: loc.string,
    identificacaoOrigem: origem.slice(0, 60),
    dataHora: dataHora!,
    pmax,
    vmpp,
    impp,
    voc,
    isc,
    desempenhoPct,
    fatorForma,
    irradianciaWm2,
    temperaturaModuloC,
    temperaturaCelulaC,
    inclinacaoGraus,
    equipamento: texto("pvameasurementunitmacaddress") || null,
    latitude,
    longitude,
    qtdModulos: qtdModulosLido !== null && Number.isInteger(qtdModulosLido) && qtdModulosLido > 0 ? qtdModulosLido : null,
    fabricanteModulo: texto("modulemfr").slice(0, 80) || null,
    modeloModulo: texto("modulemodel").slice(0, 80) || null,
    pontos,
    avisos,
  };
}
