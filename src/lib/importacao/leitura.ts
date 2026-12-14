// Etapa "Leitura do arquivo": transforma os bytes (CSV, XLSX ou XLS)
// numa tabela de textos (linhas x colunas). A linha i da tabela é a linha i+1
// da planilha, para as mensagens de erro apontarem a linha certa.
import Papa from "papaparse";
import * as XLSX from "xlsx";
import * as cptable from "xlsx/dist/cpexcel.full";
import { ErroEtapa } from "./erros";
import { dataExcelParaTexto, juntar } from "./util";

XLSX.set_cptable(cptable);

export type Tabela = string[][];
export type ResultadoLeitura = { tabela: Tabela; formato: "CSV" | "Excel"; avisos: string[] };

function ehZip(b: Uint8Array) {
  return b.length > 3 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
}
function ehOle(b: Uint8Array) {
  return b.length > 7 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
}

/** Decodifica texto: UTF-8 (com ou sem BOM), UTF-16 ou, se não for UTF-8 válido, Windows-1252. */
export function decodificarTexto(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  }
  const semBom = bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(3) : bytes;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(semBom);
  } catch {
    return new TextDecoder("windows-1252").decode(semBom);
  }
}

/**
 * Separador de colunas do CSV. Tab e ponto e vírgula têm prioridade quando aparecem
 * na maioria das linhas: no padrão brasileiro a vírgula é o separador decimal
 * ("638,90"), então ela aparece em todas as linhas sem ser o separador.
 */
export function detectarDelimitador(texto: string): string {
  const linhas = texto.split(/\r\n|\n|\r/).filter((l) => l.trim()).slice(0, 20);
  if (!linhas.length) return ",";
  const minimo = Math.max(2, Math.ceil(linhas.length / 2));
  for (const d of ["\t", ";", ",", "|"]) {
    if (linhas.filter((l) => l.includes(d)).length >= minimo) return d;
  }
  return ",";
}

function lerCsv(bytes: Uint8Array): ResultadoLeitura {
  const texto = decodificarTexto(bytes);
  if (!texto.trim()) {
    throw new ErroEtapa("leitura", "O arquivo não tem nenhum conteúdo (só espaços ou linhas em branco).", undefined,
      "Exporte o arquivo novamente a partir do sistema de origem.");
  }
  if (texto.includes("\u0000")) {
    throw new ErroEtapa("leitura", "O arquivo não parece ser uma planilha de texto (CSV): ele contém dados binários.", undefined,
      "Se for uma planilha do Excel, salve com a extensão .xlsx. Se for CSV, exporte novamente do sistema de origem.");
  }
  const r = Papa.parse<string[]>(texto, {
    delimiter: detectarDelimitador(texto),
    skipEmptyLines: false,
  });
  const errosAspas = r.errors.filter((e) => e.type === "Quotes");
  if (errosAspas.length) {
    throw new ErroEtapa(
      "leitura",
      "O arquivo CSV está mal formado: há aspas (\") abertas que não foram fechadas.",
      errosAspas.map((e) => `Perto da linha ${(e.row ?? 0) + 1}: ${e.message}`),
      "Exporte o arquivo novamente a partir do sistema de origem, sem editar no Excel ou em editor de texto.",
    );
  }
  const tabela = r.data.map((linha) => linha.map((c) => (c ?? "").trim()));
  return { tabela, formato: "CSV", avisos: [] };
}

function textoDaCelula(cel: XLSX.CellObject | undefined, sistema1904: boolean): string {
  if (!cel) return "";
  switch (cel.t) {
    case "s":
      return String(cel.v ?? "").trim();
    case "n": {
      const v = Number(cel.v);
      if (cel.z && XLSX.SSF.is_date(cel.z as string)) return dataExcelParaTexto(v, sistema1904);
      return String(v);
    }
    case "b":
      return cel.v ? "VERDADEIRO" : "FALSO";
    case "d": {
      const d = cel.v instanceof Date ? cel.v : new Date(String(cel.v));
      if (Number.isNaN(d.getTime())) return "";
      const p = (n: number) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
    }
    case "e": // erro de fórmula (#N/A, #DIV/0!...) = vazio
    case "z":
    default:
      return "";
  }
}

function lerExcel(bytes: Uint8Array): ResultadoLeitura {
  let livro: XLSX.WorkBook;
  try {
    livro = XLSX.read(bytes, { type: "array", cellNF: true, cellDates: false, dense: false });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const protegido = /password|encrypt/i.test(msg);
    throw new ErroEtapa(
      "leitura",
      protegido
        ? "A planilha está protegida por senha e não pode ser lida."
        : "Não foi possível abrir a planilha do Excel: o arquivo parece estar corrompido ou não é uma planilha.",
      [`Detalhe técnico: ${msg.slice(0, 200)}`],
      protegido
        ? "Abra no Excel, remova a senha e salve novamente como .xlsx."
        : "Abra o arquivo no Excel e salve novamente como .xlsx, ou exporte de novo do sistema de origem.",
    );
  }
  const sistema1904 = Boolean(livro.Workbook?.WBProps?.date1904);
  const avisos: string[] = [];
  let escolhida: { nome: string; tabela: Tabela } | null = null;
  const outrasComDados: string[] = [];

  for (const nome of livro.SheetNames) {
    const aba = livro.Sheets[nome];
    if (!aba || !aba["!ref"]) continue;
    const faixa = XLSX.utils.decode_range(aba["!ref"]);
    const tabela: Tabela = [];
    let temDado = false;
    for (let r = 0; r <= faixa.e.r; r++) {
      const linha: string[] = [];
      for (let c = 0; c <= faixa.e.c; c++) {
        const t = r < faixa.s.r || c < faixa.s.c ? "" : textoDaCelula(aba[XLSX.utils.encode_cell({ r, c })], sistema1904);
        if (t) temDado = true;
        linha.push(t);
      }
      tabela.push(linha);
    }
    if (!temDado) continue;
    if (!escolhida) escolhida = { nome, tabela };
    else outrasComDados.push(`"${nome}"`);
  }

  if (!escolhida) {
    throw new ErroEtapa("leitura", "A planilha está vazia: nenhuma aba tem dados.", undefined,
      "Confira se você enviou o arquivo certo e se os dados estão na planilha.");
  }
  if (outrasComDados.length) {
    avisos.push(
      `A planilha tem mais de uma aba com dados. Só a aba "${escolhida.nome}" foi lida; ${outrasComDados.length === 1 ? "a aba" : "as abas"} ${juntar(outrasComDados)} ${outrasComDados.length === 1 ? "foi ignorada" : "foram ignoradas"}.`,
    );
  }
  return { tabela: escolhida.tabela, formato: "Excel", avisos };
}

/** Lê o arquivo. O conteúdo decide o formato (não só a extensão). */
export function lerTabela(extensao: string, bytes: Uint8Array): ResultadoLeitura {
  const excel = ehZip(bytes) || ehOle(bytes) || extensao === ".xls";
  if (extensao === ".csv" && (ehZip(bytes) || ehOle(bytes))) {
    // Arquivo do Excel com extensão .csv: lemos como Excel mesmo.
    const r = lerExcel(bytes);
    r.avisos.unshift("O arquivo tem extensão .csv mas é, na verdade, uma planilha do Excel. Foi lido como Excel.");
    return r;
  }
  if (excel) return lerExcel(bytes);
  if (extensao === ".xlsx") {
    throw new ErroEtapa(
      "leitura",
      "O arquivo tem extensão .xlsx, mas não é uma planilha do Excel válida.",
      undefined,
      "Abra o arquivo no Excel e salve novamente como .xlsx, ou envie o CSV original.",
    );
  }
  return lerCsv(bytes);
}
