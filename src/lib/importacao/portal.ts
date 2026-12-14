// Exportação do PORTAL DE MONITORAMENTO DO INVERSOR.
// Ex.: "Modelo 2.csv" (30 min) e "Dados Inversor 01.csv" (60 min, dois blocos).
import { ErroEtapa } from "./erros";
import type { Tabela } from "./leitura";
import { chaveCompacta, fmt, juntar, lerDataHoraPortal, lerNumero, limparNome, plural } from "./util";

type CampoNumerico =
  | "energiaDiaKwh"
  | "potenciaAcKw"
  | "potenciaDcKw"
  | "tensaoAcV"
  | "correnteAcA"
  | "temperaturaInternaC"
  | "horasEquivalentesDia";

type CampoTexto = "usina" | "dataHora" | "inversorNome" | "numeroSerie" | "statusCodigo";

/** Colunas reconhecidas (pela chave compacta: só letras e números, sem acento). */
const COLUNAS: Record<CampoTexto | CampoNumerico, { chaves: string[]; nome: string }> = {
  usina: { chaves: ["nomedausina"], nome: "Nome da usina" },
  dataHora: { chaves: ["horario"], nome: "Horário" },
  inversorNome: { chaves: ["nomedodispositivoinversor", "nomedoinversor"], nome: "Nome do dispositivo(Inversor)" },
  numeroSerie: { chaves: ["sndodispositivo", "numerodeseriedodispositivo"], nome: "S/N do dispositivo" },
  statusCodigo: { chaves: ["statusdodispositivo"], nome: "Status do dispositivo" },
  energiaDiaKwh: { chaves: ["geracaodeenergiakwh"], nome: "Geração de energia(kWh)" },
  potenciaAcKw: { chaves: ["potenciaativatotalkw"], nome: "Potência ativa total(kW)" },
  potenciaDcKw: { chaves: ["potenciatotaldecckw"], nome: "Potência total de CC(kW)" },
  tensaoAcV: { chaves: ["tensaocav"], nome: "Tensão CA(V)" },
  correnteAcA: { chaves: ["correntecaa"], nome: "Corrente CA(A)" },
  temperaturaInternaC: { chaves: ["temperaturainternadamaquinac", "temperaturainternac"], nome: "Temperatura interna da máquina(℃)" },
  horasEquivalentesDia: { chaves: ["horasdeequivalenciadeenergiadiariah"], nome: "Horas de equivalência de energia diária(h)" },
};

const CAMPOS_NUMERICOS: CampoNumerico[] = [
  "energiaDiaKwh",
  "potenciaAcKw",
  "potenciaDcKw",
  "tensaoAcV",
  "correnteAcA",
  "temperaturaInternaC",
  "horasEquivalentesDia",
];

const RE_UDC = /^udc(\d{1,2})v$/;
const RE_IDC = /^idc(\d{1,2})a$/;

/** Chaves conhecidas que não usamos (só servem para reconhecer o cabeçalho). */
const CONHECIDAS_IGNORADAS = new Set([
  "pr",
  "numerodeseriedoequipamentodecomunicacao",
  "nomedodispositivocaixadejuncao",
  "correntecctotala",
  "tensaodobarramentoccv",
  "tensaomaisaltadacelulamv",
  "tensaomaisbaixadacelulamv",
]);

function chaveReconhecida(chave: string): boolean {
  if (RE_UDC.test(chave) || RE_IDC.test(chave) || CONHECIDAS_IGNORADAS.has(chave)) return true;
  return Object.values(COLUNAS).some((c) => c.chaves.includes(chave));
}

/** Procura a linha de cabeçalho do portal nas primeiras linhas. Devolve o índice ou -1. */
export function acharCabecalhoPortal(tabela: Tabela): number {
  const limite = Math.min(tabela.length, 15);
  for (let i = 0; i < limite; i++) {
    const chaves = tabela[i].map(chaveCompacta);
    const reconhecidas = chaves.filter((c) => c && chaveReconhecida(c)).length;
    const temPrincipal = chaves.includes("nomedausina") || chaves.includes("horario");
    if (temPrincipal && reconhecidas >= 3) return i;
  }
  return -1;
}

export type LeituraMpptArquivo = { numero: number; tensaoV: number | null; correnteA: number | null };

export type LinhaPortal = {
  linha: number;
  inversorNome: string;
  numeroSerie: string | null;
  dataHora: Date;
  statusCodigo: string | null;
  mppts: LeituraMpptArquivo[];
} & Record<CampoNumerico, number | null>;

export type DadosPortal = {
  usinaNome: string;
  linhas: LinhaPortal[];
  avisos: string[];
};

/** Etapas "Conferência das colunas" e "Validação dos dados" do portal. */
export function interpretarPortal(tabela: Tabela, linhaCabecalho: number): DadosPortal {
  const cabecalho = tabela[linhaCabecalho];
  const chaves = cabecalho.map(chaveCompacta);
  const avisos: string[] = [];

  // ---- Conferência das colunas -------------------------------------------
  const indices = {} as Record<CampoTexto | CampoNumerico, number[]>;
  for (const campo of Object.keys(COLUNAS) as (CampoTexto | CampoNumerico)[]) {
    indices[campo] = chaves.flatMap((c, i) => (COLUNAS[campo].chaves.includes(c) ? [i] : []));
  }
  const mpptTensao = new Map<number, number>();
  const mpptCorrente = new Map<number, number>();
  chaves.forEach((c, i) => {
    const u = c.match(RE_UDC);
    if (u && !mpptTensao.has(+u[1])) mpptTensao.set(+u[1], i);
    const a = c.match(RE_IDC);
    if (a && !mpptCorrente.has(+a[1])) mpptCorrente.set(+a[1], i);
  });

  const faltando: string[] = [];
  if (!indices.usina.length) faltando.push(`"${COLUNAS.usina.nome}"`);
  if (!indices.dataHora.length) faltando.push(`"${COLUNAS.dataHora.nome}"`);
  if (!indices.inversorNome.length && !indices.numeroSerie.length) {
    faltando.push(`"${COLUNAS.inversorNome.nome}" ou "${COLUNAS.numeroSerie.nome}"`);
  }
  if (faltando.length) {
    throw new ErroEtapa(
      "colunas",
      `O arquivo parece ser do portal do inversor, mas ${faltando.length === 1 ? "falta uma coluna obrigatória" : "faltam colunas obrigatórias"}.`,
      [
        ...faltando.map((f) => `Coluna não encontrada: ${f}`),
        `O cabeçalho está na linha ${linhaCabecalho + 1} e tem estas colunas: ${cabecalho.filter(Boolean).join(" | ")}`,
      ],
      "Exporte o relatório do portal novamente sem remover colunas, ou corrija o nome da coluna no cabeçalho para ficar igual ao original.",
    );
  }

  const numerosMppt = [...new Set([...mpptTensao.keys(), ...mpptCorrente.keys()])].sort((a, b) => a - b);

  const usadas = new Set<number>([
    ...Object.values(indices).flat(),
    ...mpptTensao.values(),
    ...mpptCorrente.values(),
  ]);
  const ignoradas = [...new Set(cabecalho.filter((nome, i) => nome && !usadas.has(i)))];

  // ---- Validação dos dados -----------------------------------------------
  const erros: string[] = [];
  const valor = (linha: string[], campo: CampoTexto | CampoNumerico): { texto: string; coluna: number } => {
    for (const i of indices[campo]) {
      const t = (linha[i] ?? "").trim();
      if (t) return { texto: t, coluna: i };
    }
    return { texto: "", coluna: indices[campo][0] ?? -1 };
  };
  const numero = (linhaN: number, linha: string[], coluna: number): number | null => {
    if (coluna < 0) return null;
    const bruto = (linha[coluna] ?? "").trim();
    const r = lerNumero(bruto);
    if (!r.ok) {
      erros.push(`Linha ${linhaN}, coluna "${cabecalho[coluna]}": o valor "${bruto}" não é um número.`);
      return null;
    }
    return r.valor;
  };

  const usinas = new Set<string>();
  const linhas: LinhaPortal[] = [];
  const vistas = new Set<string>();
  let resumoUsina = 0;
  let repetidasNoArquivo = 0;
  const camposComValor = new Set<string>();

  for (let i = linhaCabecalho + 1; i < tabela.length; i++) {
    const linha = tabela[i];
    const linhaN = i + 1;
    if (!linha.some((c) => c.trim())) continue;

    const usina = limparNome(valor(linha, "usina").texto);
    const inversorNome = limparNome(valor(linha, "inversorNome").texto);
    const numeroSerie = limparNome(valor(linha, "numeroSerie").texto) || null;
    if (!inversorNome && !numeroSerie) {
      resumoUsina++; // bloco de resumo da usina (sem inversor)
      if (usina) usinas.add(usina);
      continue;
    }
    if (!usina) {
      erros.push(`Linha ${linhaN}: a coluna "Nome da usina" está vazia.`);
      continue;
    }
    usinas.add(usina);

    const textoHora = valor(linha, "dataHora").texto;
    if (!textoHora) {
      erros.push(`Linha ${linhaN}: a coluna "Horário" está vazia.`);
      continue;
    }
    const dataHora = lerDataHoraPortal(textoHora);
    if (!dataHora) {
      erros.push(
        `Linha ${linhaN}, coluna "Horário": "${textoHora}" não é uma data e hora válida (esperado algo como 2026-03-10 14:30 ou 10/03/2026 14:30).`,
      );
      continue;
    }

    const numericos = {} as Record<CampoNumerico, number | null>;
    for (const campo of CAMPOS_NUMERICOS) {
      const v = valor(linha, campo);
      numericos[campo] = v.texto ? numero(linhaN, linha, v.coluna) : null;
      if (numericos[campo] !== null) camposComValor.add(campo);
    }
    const mppts: LeituraMpptArquivo[] = numerosMppt.map((n) => {
      const ct = mpptTensao.get(n);
      const cc = mpptCorrente.get(n);
      return {
        numero: n,
        tensaoV: ct === undefined ? null : numero(linhaN, linha, ct),
        correnteA: cc === undefined ? null : numero(linhaN, linha, cc),
      };
    });

    const chave = `${numeroSerie ?? inversorNome}|${dataHora.getTime()}`;
    if (vistas.has(chave)) {
      repetidasNoArquivo++;
      continue;
    }
    vistas.add(chave);

    linhas.push({
      linha: linhaN,
      inversorNome: inversorNome || numeroSerie || "",
      numeroSerie,
      dataHora,
      statusCodigo: valor(linha, "statusCodigo").texto || null,
      mppts,
      ...numericos,
    });
  }

  if (erros.length) {
    throw new ErroEtapa(
      "dados",
      `Encontramos ${plural(erros.length, "valor inválido", "valores inválidos")} no arquivo. Nada foi gravado.`,
      erros,
      "Corrija os valores indicados (ou exporte o relatório novamente do portal) e envie o arquivo de novo.",
    );
  }
  if (!linhas.length) {
    throw new ErroEtapa(
      "dados",
      "O arquivo não tem nenhuma linha de dados de inversor.",
      resumoUsina ? [`Foram encontradas ${resumoUsina} linhas de resumo da usina, mas nenhuma com nome ou número de série de inversor.`] : undefined,
      "Exporte do portal o relatório por inversor (com as colunas do dispositivo preenchidas).",
    );
  }
  if (usinas.size > 1) {
    throw new ErroEtapa(
      "dados",
      "O arquivo traz dados de mais de uma usina.",
      [`Usinas encontradas: ${juntar([...usinas].map((u) => `"${u}"`))}.`],
      "Exporte um arquivo por usina e importe cada um separadamente.",
    );
  }

  // ---- Avisos (não impedem a importação) ---------------------------------
  if (resumoUsina) {
    avisos.push(
      `${plural(resumoUsina, "linha de resumo da usina (sem inversor) foi ignorada", "linhas de resumo da usina (sem inversor) foram ignoradas")}: o GreenVision guarda os dados por inversor.`,
    );
  }
  if (repetidasNoArquivo) {
    avisos.push(
      `${plural(repetidasNoArquivo, "linha repetida", "linhas repetidas")} dentro do próprio arquivo (mesmo inversor e mesmo horário) ${repetidasNoArquivo === 1 ? "foi ignorada" : "foram ignoradas"}.`,
    );
  }
  const sempreVazias = CAMPOS_NUMERICOS.filter((c) => indices[c].length && !camposComValor.has(c)).map(
    (c) => `"${cabecalho[indices[c][0]]}"`,
  );
  if (sempreVazias.length) {
    avisos.push(`Estas colunas vieram vazias em todas as linhas: ${juntar(sempreVazias)}.`);
  }
  if (ignoradas.length) {
    avisos.push(`Colunas que o GreenVision não usa e foram ignoradas: ${juntar(ignoradas.map((n) => `"${n}"`))}.`);
  }
  if (!numerosMppt.length) {
    avisos.push("O arquivo não traz tensão e corrente das entradas (colunas Udc/Idc). Só os dados gerais do inversor foram importados.");
  }

  // As entradas exportadas explicam toda a potência CC?
  const razoes: number[] = [];
  for (const l of linhas) {
    if (l.potenciaDcKw === null || l.potenciaDcKw < 1) continue;
    let soma = 0;
    let completas = 0;
    for (const m of l.mppts) {
      if (m.tensaoV !== null && m.correnteA !== null) {
        soma += m.tensaoV * m.correnteA;
        completas++;
      }
    }
    if (completas) razoes.push(soma / 1000 / l.potenciaDcKw);
  }
  if (razoes.length >= 3) {
    const media = razoes.reduce((a, b) => a + b, 0) / razoes.length;
    if (media < 0.9) {
      avisos.push(
        `As entradas exportadas (${numerosMppt.length}) explicam, em média, só ${fmt(media * 100, 0)}% da potência CC total do inversor. A exportação parece não trazer todas as entradas: peça ao portal o relatório com todas as entradas (PV/MPPT).`,
      );
    }
  }

  return { usinaNome: [...usinas][0], linhas, avisos };
}
