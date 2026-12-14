// TESTES DO IMPORTADOR (banco local). Rodar:
//   npx tsx --conditions=react-server --env-file=.env scripts/teste-importacao.ts
// Espera a carga real já feita (Modelo 2.csv + 107 curvas). Ao final, a carga real volta ao banco.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/db";
import { desfazerImportacao, importarArquivo } from "@/lib/importacao";
import type { ResultadoImportacao } from "@/lib/importacao/tipos";

const RAIZ = join(process.cwd(), "..");
const SAIDA = process.env.PASTA_TESTE ?? join(process.env.TEMP ?? "/tmp", "greenvision-testes");
mkdirSync(SAIDA, { recursive: true });

const MODELO2 = join(RAIZ, "Modelo 2.csv");
const DADOS60 = join(RAIZ, "Dados Inversor 01.csv");
const IV_S1 = join(RAIZ, "Curva IV - ITUIUTAVA I", "Ituiutaba I", "ITUIUTABA I", "Inv1", "S1", "Inv1-S1 3-3-2025 11-08-10 AM (GMT-3).csv");

let falhasTeste = 0;
const usuarioId = 1;

function mostrar(r: ResultadoImportacao) {
  if (r.ok) {
    console.log(`   ✓ OK #${r.importacaoId}: ${r.resumo}`);
    for (const a of r.avisos) console.log(`     aviso: ${a}`);
  } else {
    console.log(`   ✗ Etapa ${r.numeroEtapa} de 7 — ${r.nomeEtapa}`);
    console.log(`     Motivo: ${r.motivo}`);
    for (const d of r.detalhes ?? []) console.log(`     - ${d}`);
    if (r.comoResolver) console.log(`     Como resolver: ${r.comoResolver}`);
  }
}

async function caso(titulo: string, nome: string, bytes: Uint8Array, esperado: "ok" | string) {
  console.log(`\n▶ ${titulo}  [${nome}]`);
  const r = await importarArquivo({ nome, bytes }, usuarioId);
  mostrar(r);
  const passou = esperado === "ok" ? r.ok : !r.ok && r.etapa === esperado;
  if (!passou) {
    falhasTeste++;
    console.log(`   !!! TESTE FALHOU: esperado ${esperado}, veio ${r.ok ? "ok" : r.etapa}`);
  }
  return r;
}

const texto = (p: string) => readFileSync(p, "utf-8").replace(/^﻿/, "");
const bytesDe = (s: string) => new TextEncoder().encode(s);

function excelSerial(y: number, m: number, d: number, h = 0, mi = 0, s = 0) {
  return (Date.UTC(y, m - 1, d, h, mi, s) - Date.UTC(1899, 11, 30)) / 86400000;
}

/** Modelo 2.csv como planilha: Horário vira célula de DATA real, números viram números. */
function modelo2ComoPlanilha(bookType: "xlsx" | "xls"): Uint8Array {
  const linhas = texto(MODELO2).split(/\r?\n/).filter(Boolean).map((l) => l.split(","));
  const ws: XLSX.WorkSheet = {};
  linhas.forEach((linha, r) => {
    linha.forEach((v, c) => {
      if (v === "") return;
      const end = XLSX.utils.encode_cell({ r, c });
      const m = v.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/);
      if (m) ws[end] = { t: "n", v: excelSerial(+m[1], +m[2], +m[3], +m[4], +m[5]), z: "yyyy-mm-dd hh:mm" };
      else if (r > 1 && /^-?\d+(\.\d+)?$/.test(v) && c !== 3 && c !== 4) ws[end] = { t: "n", v: Number(v) };
      else ws[end] = { t: "s", v };
    });
  });
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: linhas.length - 1, c: Math.max(...linhas.map((l) => l.length)) - 1 } });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Relatório");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["observação"], ["aba extra de teste"]]), "Notas");
  return new Uint8Array(XLSX.write(wb, { type: "buffer", bookType }));
}

/** Curva I-V como .xlsx: data vira célula de DATA, "=NA()" vira erro #N/A, números viram números. */
function curvaComoXlsx(): Uint8Array {
  const linhas = texto(IV_S1).split(/\r?\n/).map((l) => l.split(","));
  const ws: XLSX.WorkSheet = {};
  let maxC = 0;
  linhas.forEach((linha, r) => {
    linha.forEach((v, c) => {
      maxC = Math.max(maxC, c);
      if (v === "") return;
      const end = XLSX.utils.encode_cell({ r, c });
      if (linha[0] === "Measurement Date" && c === 1) ws[end] = { t: "n", v: excelSerial(2025, 3, 3), z: "m/d/yyyy" };
      else if (v === "=NA()") ws[end] = { t: "e", v: 0x2a };
      else if (/^-?\d+(\.\d+)?(e-?\d+)?$/i.test(v) && linha[0] !== "Sort Index") ws[end] = { t: "n", v: Number(v) };
      else ws[end] = { t: "s", v: v.replace(/^"|"$/g, "") };
    });
  });
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: linhas.length - 1, c: maxC } });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "IV");
  return new Uint8Array(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

/** Modelo 2.csv no padrão Excel brasileiro: ponto e vírgula, vírgula decimal, data dd/mm/aaaa e Windows-1252. */
function modelo2PtBrLatin1(): Uint8Array {
  const linhas = texto(MODELO2).split(/\r?\n/).filter(Boolean).map((l, i) =>
    l.split(",").map((v) => {
      if (i < 2) return v;
      const m = v.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})$/);
      if (m) return `${m[3]}/${m[2]}/${m[1]} ${m[4]}`;
      return /^-?\d+\.\d+$/.test(v) ? v.replace(".", ",") : v;
    }).join(";"),
  );
  const s = linhas.join("\r\n").replace(/℃/g, "°C");
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) <= 0xff ? s.charCodeAt(i) : 0x3f;
  return out;
}

async function idImportacao(nomeArquivo: string) {
  return (await prisma.importacao.findFirst({ where: { nomeArquivo }, orderBy: { id: "desc" } }))?.id;
}

async function desfazer(nomeArquivo: string) {
  const id = await idImportacao(nomeArquivo);
  if (!id) {
    console.log(`   (nenhuma importação de "${nomeArquivo}" para desfazer)`);
    return;
  }
  const r = await desfazerImportacao(id);
  console.log(`   ↶ desfazer #${id}: ${JSON.stringify(r)}`);
}

async function resumoInverter1() {
  const inv = await prisma.inversor.findFirst({ where: { nome: "Inverter1" } });
  if (!inv) return "sem Inverter1";
  const q = await prisma.leituraInversor.count({ where: { inversorId: inv.id } });
  const qm = await prisma.leituraMppt.count({ where: { entradaMppt: { inversorId: inv.id } } });
  const ult = await prisma.leituraInversor.findFirst({ where: { inversorId: inv.id }, orderBy: { dataHora: "desc" } });
  const p = await prisma.leituraInversor.findFirst({ where: { inversorId: inv.id, dataHora: new Date("2026-03-10T13:30:00Z") } });
  const m = await prisma.leituraMppt.findFirst({ where: { entradaMppt: { inversorId: inv.id, numero: 1 }, dataHora: new Date("2026-03-10T13:30:00Z") } });
  return `${q} leituras inv, ${qm} leituras mppt, última ${ult?.dataHora.toISOString()} energia ${ult?.energiaDiaKwh} kWh; 10:30 Pac=${p?.potenciaAcKw} Pdc=${p?.potenciaDcKw} T=${p?.temperaturaInternaC} Udc1=${m?.tensaoV} Idc1=${m?.correnteA}`;
}

async function main() {
  console.log(`Arquivos de teste em: ${SAIDA}`);
  const modelo2 = texto(MODELO2);
  const iv = texto(IV_S1);

  // ------------------------------------------------------------ ERROS
  console.log("\n==================== CASOS DE ERRO ====================");
  await caso("Arquivo vazio", "vazio.csv", new Uint8Array(), "recebimento");
  await caso("Extensão não aceita", "anotacoes.txt", bytesDe("qualquer coisa"), "recebimento");
  await caso("Arquivo grande demais", "gigante.csv", new Uint8Array(21 * 1024 * 1024).fill(65), "recebimento");
  await caso("Binário com extensão .csv", "foto.csv", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0x0d, 0, 1, 2]), "leitura");
  await caso("XLSX corrompido", "corrompido.xlsx", bytesDe("isto não é uma planilha"), "leitura");
  await caso("CSV qualquer sem as colunas", "clientes.csv", bytesDe("nome,idade,cidade\nJoão,30,Uberlândia\nMaria,25,Ituiutaba\n"), "identificacao");
  await caso("Portal sem a coluna Horário", "portal-sem-horario.csv", bytesDe(modelo2.replace("Horário", "Hora")), "colunas");
  {
    const linhas = modelo2.split("\n");
    const c = linhas[16].split(",");
    c[9] = "abc";
    linhas[16] = c.join(",");
    const c2 = linhas[20].split(",");
    c2[13] = "1.2.3";
    linhas[20] = c2.join(",");
    await caso("Portal com valor não numérico", "portal-valor-invalido.csv", bytesDe(linhas.join("\n")), "dados");
  }
  await caso("Portal com data inválida", "portal-data-invalida.csv", bytesDe(modelo2.replace("2026-03-10 09:30", "2026-13-40 09:30").replace("2026-03-10 10:00", "ontem")), "dados");
  await caso("Portal com duas usinas", "portal-duas-usinas.csv", bytesDe(modelo2.replace("UFV CLAM 05 MARIA,2026-03-10 23:30", "OUTRA USINA,2026-03-10 23:30")), "dados");
  await caso("Curva sem pontos", "curva-sem-pontos.csv", bytesDe(iv.split("VOLTS,AMPS,WATTS")[0] + "VOLTS,AMPS,WATTS\r\n"), "dados");
  await caso("Curva sem a seção IV Measurements", "curva-sem-secao.csv", bytesDe(iv.split("IV Measurements:")[0]), "colunas");
  await caso("Curva com Array Location estranho", "curva-local-estranho.csv", bytesDe(iv.replace('"Inv1-S1"', '"IT-01-01-01"')), "dados");
  await caso("Curva com ponto inválido", "curva-ponto-invalido.csv", bytesDe(iv.replace(/\r\n64\.97[^\r]*/, "\r\n64.97,xx,1219.8")), "dados");
  await caso("Reimportar arquivo já importado", "Inv1-S1 3-3-2025 11-08-10 AM (GMT-3).csv", new Uint8Array(readFileSync(IV_S1)), "duplicidade");
  await caso("Mesmo teste, arquivo com 1 byte diferente", "Inv1-S1 copia.csv", bytesDe(iv + "\r\n"), "duplicidade");
  await caso("Portal 60 min depois do 30 min (tudo repetido)", "Dados Inversor 01.csv", new Uint8Array(readFileSync(DADOS60)), "duplicidade");

  // ------------------------------------------------------------ VARIAÇÕES DE FORMATO (portal)
  console.log("\n==================== VARIAÇÕES DE FORMATO ====================");
  console.log(`Antes: ${await resumoInverter1()}`);
  await desfazer("Modelo 2.csv");
  console.log(`Depois de desfazer: ${await resumoInverter1()}`);

  const variantes: [string, string, Uint8Array][] = [
    ["Portal em .xlsx (data real + números)", "Modelo 2.xlsx", modelo2ComoPlanilha("xlsx")],
    ["Portal em .xls (Excel 97-2003)", "Modelo 2.xls", modelo2ComoPlanilha("xls")],
    ["Portal CSV ; vírgula decimal, dd/mm/aaaa, Windows-1252", "Modelo 2 ptbr.csv", modelo2PtBrLatin1()],
  ];
  for (const [titulo, nome, bytes] of variantes) {
    writeFileSync(join(SAIDA, nome), bytes);
    await caso(titulo, nome, bytes, "ok");
    console.log(`   conferência: ${await resumoInverter1()}`);
    await desfazer(nome);
  }

  // Carga real do portal de volta
  await caso("Recarga: Modelo 2.csv", "Modelo 2.csv", new Uint8Array(readFileSync(MODELO2)), "ok");
  console.log(`   conferência: ${await resumoInverter1()}`);
  await caso("Recarga: Dados Inversor 01.csv (deve recusar: tudo repetido)", "Dados Inversor 01.csv", new Uint8Array(readFileSync(DADOS60)), "duplicidade");

  // ------------------------------------------------------------ CURVA EM XLSX
  console.log("\n==================== CURVA I-V EM XLSX ====================");
  const antes = await prisma.ensaioIv.findFirst({ where: { identificacaoOrigem: "Inv1-S1" } });
  await desfazer("Inv1-S1 3-3-2025 11-08-10 AM (GMT-3).csv");
  const xlsxIv = curvaComoXlsx();
  writeFileSync(join(SAIDA, "Inv1-S1.xlsx"), xlsxIv);
  await caso("Curva I-V em .xlsx", "Inv1-S1.xlsx", xlsxIv, "ok");
  const depois = await prisma.ensaioIv.findFirst({ where: { identificacaoOrigem: "Inv1-S1" }, include: { _count: { select: { pontos: true } } } });
  const iguais =
    antes && depois &&
    antes.dataHora.getTime() === depois.dataHora.getTime() &&
    Math.abs(antes.pmaxW - depois.pmaxW) < 1e-6 &&
    antes.desempenhoPct === depois.desempenhoPct &&
    antes.temperaturaModuloC === depois.temperaturaModuloC;
  console.log(`   CSV x XLSX: data ${antes?.dataHora.toISOString()} x ${depois?.dataHora.toISOString()}, Pmax ${antes?.pmaxW} x ${depois?.pmaxW}, pontos ${depois?._count.pontos} → ${iguais ? "IGUAIS" : "DIFERENTES"}`);
  if (!iguais) falhasTeste++;
  await desfazer("Inv1-S1.xlsx");
  await caso("Recarga: Inv1-S1 CSV", "Inv1-S1 3-3-2025 11-08-10 AM (GMT-3).csv", new Uint8Array(readFileSync(IV_S1)), "ok");

  // ------------------------------------------------------------ DESFAZER
  console.log("\n==================== DESFAZER ====================");
  const r = await desfazerImportacao(999999);
  console.log(`   desfazer #999999: ${JSON.stringify(r)}`);
  if (r.ok) falhasTeste++;

  // Desfazer todas as importações do portal: o cadastro da usina CLAM deve sumir junto.
  const imps = await prisma.importacao.findMany({ where: { tipo: "PORTAL_INVERSOR" }, orderBy: { id: "desc" } });
  let ultimo: Awaited<ReturnType<typeof desfazerImportacao>> | null = null;
  for (const i of imps) {
    ultimo = await desfazerImportacao(i.id);
    console.log(`   ↶ desfazer #${i.id}: ${JSON.stringify(ultimo)}`);
  }
  const usinaSumiu = !(await prisma.usina.findFirst({ where: { nome: "UFV CLAM 05 MARIA" } }));
  const limpezaOk = usinaSumiu && ultimo?.ok && ultimo.cadastrosRemovidos.some((c) => c.startsWith("Usina"));
  console.log(`   limpeza do cadastro (usina, inversor e entradas removidos): ${limpezaOk ? "OK" : "FALHOU"}`);
  if (!limpezaOk) falhasTeste++;

  // ------------------------------------------------------------ CARGA FINAL DO PORTAL
  console.log("\n==================== CARGA FINAL DO PORTAL ====================");
  await caso("Carga final: Modelo 2.csv (30 min, mais completo)", "Modelo 2.csv", new Uint8Array(readFileSync(MODELO2)), "ok");
  console.log(`   conferência: ${await resumoInverter1()}`);
  await caso("Carga final: Dados Inversor 01.csv (60 min; tudo já existe)", "Dados Inversor 01.csv", new Uint8Array(readFileSync(DADOS60)), "duplicidade");

  // ------------------------------------------------------------ CONTAGENS FINAIS
  const c = {
    usinas: await prisma.usina.count(),
    inversores: await prisma.inversor.count(),
    entradas: await prisma.entradaMppt.count(),
    strings: await prisma.stringFv.count(),
    importacoes: await prisma.importacao.count(),
    leiturasInv: await prisma.leituraInversor.count(),
    leiturasMppt: await prisma.leituraMppt.count(),
    ensaios: await prisma.ensaioIv.count(),
    pontos: await prisma.pontoIv.count(),
  };
  console.log(`\nContagens finais: ${JSON.stringify(c)}`);
  console.log(falhasTeste ? `\n${falhasTeste} TESTE(S) FALHARAM` : "\nTODOS OS TESTES PASSARAM");
  process.exitCode = falhasTeste ? 1 : 0;
}

main().finally(() => prisma.$disconnect());
