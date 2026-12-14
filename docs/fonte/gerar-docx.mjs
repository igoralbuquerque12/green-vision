// Gera as documentações em Word (.docx) a partir dos textos em docs/fonte/*.md
//
// Uso (dentro da pasta greenvision):  npm run docs:gerar
//
// Estilo fixo: tudo preto, uma fonte só (Arial), títulos diferenciados apenas
// por negrito e tamanho, tabelas com borda fina preta, página A4.
//
// Marcações aceitas nos arquivos .md:
//   ::capa ... ::fim     página de capa (1ª linha = título, 2ª = subtítulo, demais = linhas simples)
//   ::quebra             quebra de página
//   # / ## / ###         títulos de nível 1, 2 e 3
//   - item               lista com marcadores
//   1. item              lista numerada
//   | a | b |            tabela (1ª linha = cabeçalho, 2ª linha = separador |---|)
//   ```                  bloco de comando (mostrado recuado, mesma fonte)
//   **negrito**          negrito dentro do texto
//   `texto`              nome técnico (aparece como texto normal, sem as crases)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  LevelFormat,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  HeadingLevel,
} from "docx";

const PASTA_FONTE = path.dirname(fileURLToPath(import.meta.url));
const PASTA_SAIDA = path.resolve(PASTA_FONTE, "..");

const DOCUMENTOS = [
  { fonte: "como-funciona.md", saida: "GreenVision - Como funciona.docx", titulo: "GreenVision: como funciona" },
  {
    fonte: "o-que-mudou-no-banco.md",
    saida: "GreenVision - O que mudou no banco de dados.docx",
    titulo: "GreenVision: o que mudou no banco de dados",
  },
];

// ---------------------------------------------------------------------------
// Medidas (DXA: 1 cm = 567; meio ponto: 11 pt = 22)
// ---------------------------------------------------------------------------
const FONTE = "Arial";
const PRETO = "000000";
const MARGEM = 1417; // 2,5 cm
const LARGURA_A4 = 11906;
const ALTURA_A4 = 16838;
const LARGURA_TEXTO = LARGURA_A4 - 2 * MARGEM; // 9072

const TAM = { corpo: 22, h1: 36, h2: 28, h3: 24, capaTitulo: 52, capaSub: 30, capaLinha: 22, rodape: 18, tabela: 19, comando: 20 };

const BORDA = { style: BorderStyle.SINGLE, size: 4, color: PRETO };
const BORDAS_TABELA = { top: BORDA, bottom: BORDA, left: BORDA, right: BORDA, insideHorizontal: BORDA, insideVertical: BORDA };

// ---------------------------------------------------------------------------
// Texto em linha: **negrito** e `nome técnico`
// ---------------------------------------------------------------------------
function trechos(texto, { tamanho = TAM.corpo, negritoBase = false } = {}) {
  const runs = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let ultimo = 0;
  let m;
  const add = (t, negrito) => {
    if (!t) return;
    runs.push(new TextRun({ text: t, bold: negrito || negritoBase, size: tamanho, font: FONTE, color: PRETO }));
  };
  while ((m = re.exec(texto))) {
    add(texto.slice(ultimo, m.index), false);
    const pedaco = m[0];
    if (pedaco.startsWith("**")) add(pedaco.slice(2, -2), true);
    else add(pedaco.slice(1, -1), false);
    ultimo = m.index + pedaco.length;
  }
  add(texto.slice(ultimo), false);
  return runs.length ? runs : [new TextRun({ text: "", size: tamanho, font: FONTE })];
}

function paragrafo(texto, opcoes = {}) {
  return new Paragraph({ children: trechos(texto), spacing: { after: 140, line: 288 }, ...opcoes });
}

function titulo(nivel, texto) {
  const heading = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3][nivel - 1];
  return new Paragraph({ heading, children: [new TextRun({ text: texto, font: FONTE, color: PRETO, bold: true })] });
}

// ---------------------------------------------------------------------------
// Tabelas
// ---------------------------------------------------------------------------
function dividirLinhaTabela(linha) {
  let s = linha.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split("|").map((c) => c.trim());
}

// Larguras das colunas: cada coluna tem no mínimo o espaço da sua palavra mais
// longa (para nunca quebrar uma palavra no meio); o que sobra é dividido conforme
// a quantidade de texto de cada coluna.
function larguras(linhas) {
  const n = linhas[0].length;
  const limpo = (s) => (s ?? "").replace(/\*\*|`/g, "");
  const LARG_LETRA = 108; // largura média de uma letra a 9,5 pt (DXA)
  const FOLGA = 240; // margens internas da célula + folga
  const minimos = Array.from({ length: n }, (_, j) => {
    const maiorPalavra = Math.max(
      ...linhas.map((l, k) => Math.max(0, ...limpo(l[j]).split(/\s+/).map((p) => p.length * (k === 0 ? 1.1 : 1)))),
    );
    return Math.min(Math.round(maiorPalavra * LARG_LETRA + FOLGA), Math.round(LARGURA_TEXTO * 0.45));
  });
  const pesos = Array.from({ length: n }, (_, j) => {
    const media = linhas.reduce((s, l) => s + limpo(l[j]).length, 0) / linhas.length;
    const maior = Math.max(...linhas.map((l) => limpo(l[j]).length));
    return Math.max(1, 0.65 * media + 0.35 * maior);
  });
  let somaMin = minimos.reduce((a, b) => a + b, 0);
  let ws;
  if (somaMin >= LARGURA_TEXTO) {
    ws = minimos.map((m) => Math.floor((m / somaMin) * LARGURA_TEXTO));
  } else {
    // distribui a sobra proporcionalmente ao texto que excede o mínimo de cada coluna
    const sobra = LARGURA_TEXTO - somaMin;
    const excesso = pesos.map((p, j) => Math.max(0.5, p * LARG_LETRA - minimos[j]));
    const somaExc = excesso.reduce((a, b) => a + b, 0);
    ws = minimos.map((m, j) => Math.floor(m + (excesso[j] / somaExc) * sobra));
  }
  ws[ws.length - 1] += LARGURA_TEXTO - ws.reduce((a, b) => a + b, 0);
  return ws;
}

function tabela(linhasBrutas) {
  const linhas = linhasBrutas.map(dividirLinhaTabela);
  const cabecalho = linhas[0];
  const corpo = linhas.slice(2); // pula o separador
  const todas = [cabecalho, ...corpo];
  const ws = larguras(todas);
  const celula = (texto, j, eCabecalho) =>
    new TableCell({
      width: { size: ws[j], type: WidthType.DXA },
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      children: [
        new Paragraph({
          children: trechos(texto, { tamanho: TAM.tabela, negritoBase: eCabecalho }),
          spacing: { after: 0, line: 264 },
        }),
      ],
    });
  return new Table({
    width: { size: LARGURA_TEXTO, type: WidthType.DXA },
    columnWidths: ws,
    borders: BORDAS_TABELA,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: cabecalho.map((t, j) => celula(t, j, true)) }),
      ...corpo.map(
        (l) => new TableRow({ cantSplit: true, children: cabecalho.map((_, j) => celula(l[j] ?? "", j, false)) }),
      ),
    ],
  });
}

// ---------------------------------------------------------------------------
// Conversor de linhas .md em blocos do Word
// ---------------------------------------------------------------------------
function converter(md) {
  const linhas = md.replace(/\r\n/g, "\n").split("\n");
  const blocos = [];
  let instanciaLista = 0;
  let i = 0;

  const espacoDepoisDeTabela = () => blocos.push(new Paragraph({ children: [], spacing: { after: 80 } }));

  while (i < linhas.length) {
    const linha = linhas[i];
    const t = linha.trim();

    if (t === "") { i++; continue; }

    if (t === "::quebra") { blocos.push(new Paragraph({ children: [new PageBreak()] })); i++; continue; }

    if (t === "::capa") {
      const capa = [];
      i++;
      while (i < linhas.length && linhas[i].trim() !== "::fim") { if (linhas[i].trim()) capa.push(linhas[i].trim()); i++; }
      i++;
      blocos.push(new Paragraph({ children: [], spacing: { before: 3600 } }));
      capa.forEach((texto, k) => {
        const tamanho = k === 0 ? TAM.capaTitulo : k === 1 ? TAM.capaSub : TAM.capaLinha;
        blocos.push(
          new Paragraph({
            children: [new TextRun({ text: texto, font: FONTE, color: PRETO, size: tamanho, bold: k < 2 })],
            spacing: { after: k === 0 ? 200 : k === 1 ? 1200 : 80 },
          }),
        );
      });
      blocos.push(new Paragraph({ children: [new PageBreak()] }));
      continue;
    }

    const h = /^(#{1,3})\s+(.*)$/.exec(t);
    if (h) { blocos.push(titulo(h[1].length, h[2])); i++; continue; }

    if (t.startsWith("```")) {
      i++;
      while (i < linhas.length && !linhas[i].trim().startsWith("```")) {
        blocos.push(
          new Paragraph({
            children: [new TextRun({ text: linhas[i], font: FONTE, color: PRETO, size: TAM.comando })],
            indent: { left: 567 },
            spacing: { after: 40 },
          }),
        );
        i++;
      }
      i++;
      blocos.push(new Paragraph({ children: [], spacing: { after: 60 } }));
      continue;
    }

    if (t.startsWith("|")) {
      const grupo = [];
      while (i < linhas.length && linhas[i].trim().startsWith("|")) { grupo.push(linhas[i]); i++; }
      blocos.push(tabela(grupo));
      espacoDepoisDeTabela();
      continue;
    }

    if (/^- /.test(t)) {
      while (i < linhas.length && /^- /.test(linhas[i].trim())) {
        blocos.push(
          new Paragraph({
            children: trechos(linhas[i].trim().slice(2)),
            numbering: { reference: "marcadores", level: 0 },
            spacing: { after: 80, line: 288 },
          }),
        );
        i++;
      }
      blocos.push(new Paragraph({ children: [], spacing: { after: 60 } }));
      continue;
    }

    if (/^\d+\. /.test(t)) {
      instanciaLista++;
      while (i < linhas.length && /^\d+\. /.test(linhas[i].trim())) {
        blocos.push(
          new Paragraph({
            children: trechos(linhas[i].trim().replace(/^\d+\. /, "")),
            numbering: { reference: "numeros", level: 0, instance: instanciaLista },
            spacing: { after: 80, line: 288 },
          }),
        );
        i++;
      }
      blocos.push(new Paragraph({ children: [], spacing: { after: 60 } }));
      continue;
    }

    // parágrafo: junta linhas seguidas
    const partes = [];
    while (i < linhas.length) {
      const u = linhas[i].trim();
      if (u === "" || u.startsWith("|") || u.startsWith("#") || u.startsWith("```") || u.startsWith("::") || /^- /.test(u) || /^\d+\. /.test(u)) break;
      partes.push(u);
      i++;
    }
    blocos.push(paragrafo(partes.join(" ")));
  }
  return blocos;
}

// ---------------------------------------------------------------------------
// Documento
// ---------------------------------------------------------------------------
function estiloTitulo(id, nome, tamanho, antes, depois) {
  return {
    id,
    name: nome,
    basedOn: "Normal",
    next: "Normal",
    quickFormat: true,
    run: { font: FONTE, size: tamanho, bold: true, color: PRETO },
    paragraph: { spacing: { before: antes, after: depois }, keepNext: true, keepLines: true },
  };
}

function montarDocumento(md, tituloDoc) {
  return new Document({
    creator: "GreenVision",
    title: tituloDoc,
    description: tituloDoc,
    styles: {
      default: {
        document: { run: { font: FONTE, size: TAM.corpo, color: PRETO, language: { value: "pt-BR" } } },
        heading1: { run: { font: FONTE, size: TAM.h1, bold: true, color: PRETO }, paragraph: { spacing: { before: 480, after: 200 }, keepNext: true, keepLines: true } },
        heading2: { run: { font: FONTE, size: TAM.h2, bold: true, color: PRETO }, paragraph: { spacing: { before: 360, after: 140 }, keepNext: true, keepLines: true } },
        heading3: { run: { font: FONTE, size: TAM.h3, bold: true, color: PRETO }, paragraph: { spacing: { before: 280, after: 120 }, keepNext: true, keepLines: true } },
        // Estilos que a biblioteca cria por padrão com cor: forçados a preto, mesmo sem uso.
        heading4: { run: { font: FONTE, size: TAM.corpo, bold: true, color: PRETO }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true } },
        heading5: { run: { font: FONTE, size: TAM.corpo, bold: true, color: PRETO }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true } },
        heading6: { run: { font: FONTE, size: TAM.corpo, bold: true, color: PRETO }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true } },
        title: { run: { font: FONTE, size: TAM.capaTitulo, bold: true, color: PRETO } },
        hyperlink: { run: { font: FONTE, color: PRETO, underline: {} } },
      },
      paragraphStyles: [
        estiloTitulo("Heading1", "Heading 1", TAM.h1, 480, 200),
        estiloTitulo("Heading2", "Heading 2", TAM.h2, 360, 140),
        estiloTitulo("Heading3", "Heading 3", TAM.h3, 280, 120),
        { id: "Caption", name: "caption", basedOn: "Normal", next: "Normal", run: { font: FONTE, size: 18, color: PRETO } },
      ],
    },
    numbering: {
      config: [
        {
          reference: "marcadores",
          levels: [
            { level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 284 } }, run: { font: FONTE, color: PRETO } } },
          ],
        },
        {
          reference: "numeros",
          levels: [
            { level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 340 } }, run: { font: FONTE, color: PRETO } } },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: LARGURA_A4, height: ALTURA_A4 },
            margin: { top: MARGEM, bottom: MARGEM, left: MARGEM, right: MARGEM, footer: 567 },
          },
          titlePage: true, // capa sem número de página
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: `${tituloDoc}  |  página `, font: FONTE, size: TAM.rodape, color: PRETO }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONTE, size: TAM.rodape, color: PRETO }),
                  new TextRun({ text: " de ", font: FONTE, size: TAM.rodape, color: PRETO }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONTE, size: TAM.rodape, color: PRETO }),
                ],
              }),
            ],
          }),
          first: new Footer({ children: [new Paragraph({ children: [] })] }),
        },
        children: converter(md),
      },
    ],
  });
}

for (const doc of DOCUMENTOS) {
  const md = fs.readFileSync(path.join(PASTA_FONTE, doc.fonte), "utf8");
  const buffer = await Packer.toBuffer(montarDocumento(md, doc.titulo));
  const destino = path.join(PASTA_SAIDA, doc.saida);
  fs.writeFileSync(destino, buffer);
  console.log(`Gerado: ${path.relative(process.cwd(), destino)}`);
}
