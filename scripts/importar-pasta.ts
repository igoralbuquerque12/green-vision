// Importa todos os arquivos (.csv, .xlsx, .xls) de uma ou mais pastas/arquivos,
// usando o mesmo importador da tela, e imprime um relatório de conferência.
//
// Uso:  npm run importar:pasta -- "<pasta ou arquivo>" ["<outro>" ...]
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { prisma } from "@/lib/db";
import { importarArquivo } from "@/lib/importacao";
import { EXTENSOES_ACEITAS } from "@/lib/importacao/tipos";

function listar(caminho: string, saida: string[], ignorados: Map<string, number>) {
  const info = statSync(caminho);
  if (info.isDirectory()) {
    const itens = readdirSync(caminho).sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
    for (const item of itens) listar(join(caminho, item), saida, ignorados);
    return;
  }
  const ext = extname(caminho).toLowerCase();
  if (EXTENSOES_ACEITAS.includes(ext)) saida.push(caminho);
  else ignorados.set(ext || "(sem extensão)", (ignorados.get(ext || "(sem extensão)") ?? 0) + 1);
}

const n = (v: number | null | undefined, casas = 1) =>
  v === null || v === undefined ? "—" : v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

async function main() {
  const caminhos = process.argv.slice(2);
  if (!caminhos.length) {
    console.error('Uso: npm run importar:pasta -- "<pasta ou arquivo>" [...]');
    process.exit(1);
  }
  const arquivos: string[] = [];
  const ignorados = new Map<string, number>();
  for (const c of caminhos) listar(c, arquivos, ignorados);

  const usuario = await prisma.usuario.findFirst({ orderBy: { id: "asc" } });
  console.log(`\nImportando ${arquivos.length} arquivo(s) como "${usuario?.login ?? "(sem usuário)"}"...`);
  if (ignorados.size) {
    console.log(`Ignorados (não são planilhas): ${[...ignorados].map(([e, q]) => `${q} ${e}`).join(", ")}`);
  }
  console.log("");

  let ok = 0;
  let falhas = 0;
  const inicio = Date.now();
  for (const caminho of arquivos) {
    const r = await importarArquivo({ nome: basename(caminho), bytes: new Uint8Array(readFileSync(caminho)) }, usuario?.id ?? null);
    if (r.ok) {
      ok++;
      console.log(`✓ ${r.arquivo}\n    ${r.resumo}`);
      for (const a of r.avisos) console.log(`    aviso: ${a}`);
    } else {
      falhas++;
      console.log(`✗ ${r.arquivo}\n    Etapa ${r.numeroEtapa} de 7 (${r.nomeEtapa}): ${r.motivo}`);
      for (const d of r.detalhes ?? []) console.log(`    - ${d}`);
      if (r.comoResolver) console.log(`    Como resolver: ${r.comoResolver}`);
    }
  }
  console.log(`\n${ok} importado(s), ${falhas} com falha, em ${((Date.now() - inicio) / 1000).toFixed(1)} s.`);

  // ---------------------------------------------------------------- conferência
  console.log("\n================ RELATÓRIO DE CONFERÊNCIA ================");
  const contagens = {
    usina: await prisma.usina.count(),
    inversor: await prisma.inversor.count(),
    entrada_mppt: await prisma.entradaMppt.count(),
    string_fv: await prisma.stringFv.count(),
    importacao: await prisma.importacao.count(),
    leitura_inversor: await prisma.leituraInversor.count(),
    leitura_mppt: await prisma.leituraMppt.count(),
    ensaio_iv: await prisma.ensaioIv.count(),
    ponto_iv: await prisma.pontoIv.count(),
  };
  for (const [tabela, q] of Object.entries(contagens)) console.log(`${tabela.padEnd(18)} ${String(q).padStart(7)}`);

  const usinas = await prisma.usina.findMany({ include: { _count: { select: { inversores: true } } }, orderBy: { nome: "asc" } });
  console.log("\nUsinas:");
  for (const u of usinas) console.log(`  - ${u.nome} (${u._count.inversores} inversores; lat ${u.latitude ?? "—"}, long ${u.longitude ?? "—"})`);

  console.log("\nValores de controle (esperado x encontrado):");
  const conferir = (rotulo: string, esperado: string, encontrado: string) =>
    console.log(`  ${esperado === encontrado ? "✓" : "✗"} ${rotulo}: esperado ${esperado}, encontrado ${encontrado}`);

  const inv1 = await prisma.inversor.findFirst({ where: { nome: "Inverter1" } });
  if (inv1) {
    const ultima = await prisma.leituraInversor.findFirst({
      where: { inversorId: inv1.id, energiaDiaKwh: { not: null } },
      orderBy: { dataHora: "desc" },
    });
    const maxPot = await prisma.leituraInversor.aggregate({ where: { inversorId: inv1.id }, _max: { potenciaAcKw: true } });
    conferir("Energia no fim do dia 10/03/2026 (Inverter1)", "504,5 kWh", `${n(ultima?.energiaDiaKwh)} kWh`);
    conferir("Potência AC máxima (Inverter1)", "75,1 kW", `${n(maxPot._max.potenciaAcKw)} kW`);
    conferir("Leituras do Inverter1", "48", String(await prisma.leituraInversor.count({ where: { inversorId: inv1.id } })));
  }
  conferir("Testes de curva I-V", "107", String(contagens.ensaio_iv));
  conferir("Pontos de curva I-V", "53.500", contagens.ponto_iv.toLocaleString("pt-BR"));

  const desempenho = async (inversor: string, numero: number) => {
    const e = await prisma.ensaioIv.findFirst({
      where: { stringFv: { numero, inversor: { nome: inversor } } },
      orderBy: { dataHora: "desc" },
    });
    return e ? `${n(e.desempenhoPct)}%` : "(não encontrado)";
  };
  conferir("Desempenho Inv3-S7", "75,0%", await desempenho("Inv3", 7));
  conferir("Desempenho Inv5-S6", "103,5%", await desempenho("Inv5", 6));
  conferir("Desempenho Inv5-S5", "24,0%", await desempenho("Inv5", 5));
  conferir("Desempenho Inv1-S1", "90,6%", await desempenho("Inv1", 1));

  const ff = await prisma.ensaioIv.aggregate({ _min: { fatorForma: true }, _max: { fatorForma: true } });
  console.log(`  · Fator de forma (min–máx): ${n(ff._min.fatorForma, 2)} – ${n(ff._max.fatorForma, 2)} (esperado 0,66 – 0,78)`);
  console.log("==========================================================\n");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
