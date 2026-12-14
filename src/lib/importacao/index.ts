// PONTO DE ENTRADA DO IMPORTADOR (lado do servidor).
// As assinaturas abaixo são o contrato usado pela rota /api/importar e pela tela de importações.
//
// Caminho de um arquivo (as 7 etapas de ETAPAS):
//  1 recebimento  -> nome, extensão, tamanho
//  2 leitura      -> bytes viram uma tabela de textos (CSV ou Excel)
//  3 identificacao-> portal do inversor ou curva I-V?
//  4 colunas      -> as colunas/campos obrigatórios existem?
//  5 dados        -> cada valor é válido? (números, datas, localização)
//  6 duplicidade  -> este arquivo (ou estes dados) já foi importado?
//  7 gravacao     -> grava tudo numa transação (ou nada)
import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { ErroEtapa, erroInesperado, montarFalha } from "./erros";
import { ehCurvaIv, interpretarCurvaIv } from "./curvaIv";
import { gravarCurva, gravarPortal, type MetaArquivo } from "./gravacao";
import { lerTabela, type Tabela } from "./leitura";
import { acharCabecalhoPortal, interpretarPortal } from "./portal";
import {
  EXTENSOES_ACEITAS,
  TAMANHO_MAXIMO_BYTES,
  type IdEtapa,
  type ResultadoDesfazer,
  type ResultadoImportacao,
} from "./tipos";
import { fmtData, juntar } from "./util";

export type ArquivoRecebido = { nome: string; bytes: Uint8Array };

function extensaoDe(nome: string): string {
  const m = nome.toLowerCase().match(/\.[a-z0-9]+$/);
  return m ? m[0] : "";
}

function identificar(tabela: Tabela): { tipo: "CURVA_IV" } | { tipo: "PORTAL_INVERSOR"; linhaCabecalho: number } {
  if (ehCurvaIv(tabela)) return { tipo: "CURVA_IV" };
  const linhaCabecalho = acharCabecalhoPortal(tabela);
  if (linhaCabecalho >= 0) return { tipo: "PORTAL_INVERSOR", linhaCabecalho };
  const primeira = tabela.find((l) => l.some((c) => c.trim()));
  throw new ErroEtapa(
    "identificacao",
    "Não reconhecemos este arquivo: ele não é uma exportação do portal do inversor nem um teste de curva I-V.",
    [
      `Início do arquivo: "${(primeira ?? []).filter(Boolean).join(", ").slice(0, 160)}"`,
      'Portal do inversor: esperamos uma linha de cabeçalho com as colunas "Nome da usina" e "Horário" (nas primeiras linhas).',
      'Curva I-V: esperamos que a primeira linha comece com "SOLMETRIC PVA IV DATA" (arquivo do software Solmetric PV Analyzer).',
    ],
    "Envie o arquivo original exportado pelo portal do inversor ou pelo software do traçador de curva, sem alterar o cabeçalho.",
  );
}

/** Lê, valida e grava um arquivo. Nunca lança erro: sempre devolve um ResultadoImportacao. */
export async function importarArquivo(arquivo: ArquivoRecebido, usuarioId: number | null): Promise<ResultadoImportacao> {
  const nome = (arquivo.nome.split(/[\\/]/).pop() || arquivo.nome || "arquivo sem nome").trim();
  let etapa: IdEtapa = "recebimento";
  try {
    // 1. Recebimento ---------------------------------------------------------
    const extensao = extensaoDe(nome);
    if (!EXTENSOES_ACEITAS.includes(extensao)) {
      throw new ErroEtapa(
        "recebimento",
        `Tipo de arquivo não aceito${extensao ? ` (${extensao})` : " (o arquivo não tem extensão)"}.`,
        [`Aceitamos apenas planilhas: ${EXTENSOES_ACEITAS.join(", ")}.`],
        "Envie a planilha exportada pelo portal do inversor (CSV ou Excel) ou o CSV do teste de curva I-V.",
      );
    }
    if (arquivo.bytes.length === 0) {
      throw new ErroEtapa("recebimento", "O arquivo está vazio (0 bytes).", undefined,
        "Exporte o arquivo novamente a partir do sistema de origem e envie de novo.");
    }
    if (arquivo.bytes.length > TAMANHO_MAXIMO_BYTES) {
      throw new ErroEtapa(
        "recebimento",
        `O arquivo é grande demais (${(arquivo.bytes.length / 1024 / 1024).toFixed(1).replace(".", ",")} MB; o limite é ${TAMANHO_MAXIMO_BYTES / 1024 / 1024} MB).`,
        undefined,
        "Exporte um período menor (por exemplo, um mês por arquivo) e envie em partes.",
      );
    }

    // 2. Leitura -------------------------------------------------------------
    etapa = "leitura";
    const leitura = lerTabela(extensao, arquivo.bytes);

    // 3. Identificação -------------------------------------------------------
    etapa = "identificacao";
    const tipo = identificar(leitura.tabela);

    // 4 e 5. Colunas e dados -------------------------------------------------
    etapa = "colunas";
    const dados =
      tipo.tipo === "CURVA_IV"
        ? { tipo: "CURVA_IV" as const, curva: interpretarCurvaIv(leitura.tabela) }
        : { tipo: "PORTAL_INVERSOR" as const, portal: interpretarPortal(leitura.tabela, tipo.linhaCabecalho) };
    const avisosLeitura = leitura.avisos;

    // 6. Duplicidade (arquivo idêntico) ---------------------------------------
    etapa = "duplicidade";
    const hash = createHash("sha256").update(arquivo.bytes).digest("hex");
    const anterior = await prisma.importacao.findUnique({ where: { hashArquivo: hash }, include: { usuario: true } });
    if (anterior) {
      throw new ErroEtapa(
        "duplicidade",
        "Este arquivo já foi importado antes.",
        [
          `Importação nº ${anterior.id}, em ${fmtData(anterior.criadoEm, true)}${anterior.usuario ? `, por ${anterior.usuario.nome}` : ""}${anterior.nomeArquivo !== nome ? ` (com o nome "${anterior.nomeArquivo}")` : ""}.`,
        ],
        "Não é preciso importar de novo. Se quiser reimportar, desfaça a importação anterior na tela Histórico de importações e envie o arquivo outra vez.",
      );
    }

    // 7. Gravação --------------------------------------------------------------
    etapa = "gravacao";
    const meta: MetaArquivo = { nomeArquivo: nome, hashArquivo: hash, tamanhoBytes: arquivo.bytes.length, usuarioId };
    const gravado = await prisma.$transaction(
      async (tx) => {
        if (dados.tipo === "CURVA_IV") {
          dados.curva.avisos.unshift(...avisosLeitura);
          return gravarCurva(tx, dados.curva, meta);
        }
        dados.portal.avisos.unshift(...avisosLeitura);
        return gravarPortal(tx, dados.portal, meta);
      },
      { timeout: 60_000, maxWait: 20_000 },
    );

    return {
      ok: true,
      arquivo: nome,
      importacaoId: gravado.importacaoId,
      tipo: dados.tipo,
      usina: gravado.usina,
      resumo: gravado.resumo,
      registros: gravado.registros,
      avisos: gravado.avisos,
    };
  } catch (e) {
    if (e instanceof ErroEtapa) return montarFalha(nome, e);
    // Corrida rara: o mesmo arquivo gravado por outra requisição ao mesmo tempo.
    const codigo = typeof e === "object" && e !== null && "code" in e ? String((e as { code: unknown }).code) : "";
    if (codigo === "P2002" && /hash_arquivo|hashArquivo/.test(JSON.stringify((e as { meta?: unknown }).meta ?? ""))) {
      return montarFalha(
        nome,
        new ErroEtapa("duplicidade", "Este arquivo já foi importado antes (outra importação acabou de gravá-lo).", undefined,
          "Veja a tela Histórico de importações."),
      );
    }
    console.error(`[importacao] erro inesperado na etapa ${etapa} (${nome}):`, e);
    return montarFalha(nome, erroInesperado(etapa, e));
  }
}

/** Apaga uma importação, todas as medições dela e os cadastros que ficarem vazios. */
export async function desfazerImportacao(importacaoId: number): Promise<ResultadoDesfazer> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const imp = await tx.importacao.findUnique({ where: { id: importacaoId } });
        if (!imp) {
          return { ok: false as const, motivo: `A importação nº ${importacaoId} não existe (talvez já tenha sido desfeita).` };
        }
        const usinaId = imp.usinaId;
        await tx.importacao.delete({ where: { id: imp.id } }); // as medições vão junto (cascata)

        const removidos: string[] = [];
        if (usinaId !== null) {
          // Strings sem nenhum teste
          const strings = await tx.stringFv.findMany({
            where: { inversor: { usinaId }, ensaios: { none: {} } },
            include: { inversor: true },
            orderBy: [{ inversorId: "asc" }, { numero: "asc" }],
          });
          if (strings.length) {
            await tx.stringFv.deleteMany({ where: { id: { in: strings.map((s) => s.id) } } });
            const porInversor = new Map<string, number[]>();
            for (const s of strings) porInversor.set(s.inversor.nome, [...(porInversor.get(s.inversor.nome) ?? []), s.numero]);
            for (const [inv, nums] of porInversor) {
              removidos.push(`${nums.length === 1 ? "String" : "Strings"} ${juntar(nums.map(String))} do inversor ${inv}`);
            }
          }
          // Entradas sem leitura e sem string
          const entradas = await tx.entradaMppt.findMany({
            where: { inversor: { usinaId }, leituras: { none: {} }, strings: { none: {} } },
            include: { inversor: true },
            orderBy: [{ inversorId: "asc" }, { numero: "asc" }],
          });
          if (entradas.length) {
            await tx.entradaMppt.deleteMany({ where: { id: { in: entradas.map((e) => e.id) } } });
            const porInversor = new Map<string, number[]>();
            for (const e of entradas) porInversor.set(e.inversor.nome, [...(porInversor.get(e.inversor.nome) ?? []), e.numero]);
            for (const [inv, nums] of porInversor) {
              removidos.push(`${nums.length === 1 ? "Entrada" : "Entradas"} ${juntar(nums.map(String))} do inversor ${inv}`);
            }
          }
          // Inversores sem nada
          const inversores = await tx.inversor.findMany({
            where: { usinaId, leituras: { none: {} }, strings: { none: {} }, entradas: { none: {} } },
            orderBy: { nome: "asc" },
          });
          if (inversores.length) {
            await tx.inversor.deleteMany({ where: { id: { in: inversores.map((i) => i.id) } } });
            removidos.push(`${inversores.length === 1 ? "Inversor" : "Inversores"} ${juntar(inversores.map((i) => i.nome))}`);
          }
          // Usina sem inversores e sem outras importações
          const usina = await tx.usina.findFirst({
            where: { id: usinaId, inversores: { none: {} }, importacoes: { none: {} } },
          });
          if (usina) {
            await tx.usina.delete({ where: { id: usina.id } });
            removidos.push(`Usina ${usina.nome}`);
          }
        }
        return { ok: true as const, arquivo: imp.nomeArquivo, registrosApagados: imp.registros, cadastrosRemovidos: removidos };
      },
      { timeout: 60_000, maxWait: 20_000 },
    );
  } catch (e) {
    console.error(`[importacao] erro ao desfazer a importação ${importacaoId}:`, e);
    const msg = e instanceof Error ? e.message.split("\n").filter(Boolean).pop() : String(e);
    return { ok: false, motivo: `Erro inesperado ao desfazer a importação: nada foi apagado. (${msg?.slice(0, 200)})` };
  }
}

