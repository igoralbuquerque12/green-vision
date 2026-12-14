// Etapa "Gravação no banco de dados". Tudo dentro de uma transação:
// se qualquer coisa falhar, nada fica gravado.
import "server-only";
import type { Prisma } from "@prisma/client";
import { ErroEtapa } from "./erros";
import type { DadosCurva } from "./curvaIv";
import type { DadosPortal } from "./portal";
import { fmtData, juntar, plural } from "./util";

type Tx = Prisma.TransactionClient;

export type MetaArquivo = {
  nomeArquivo: string;
  hashArquivo: string;
  tamanhoBytes: number;
  usuarioId: number | null;
};

export type Gravado = {
  importacaoId: number;
  usina: { id: number; nome: string };
  registros: number;
  resumo: string;
  avisos: string[];
};

/** Acha a usina pelo nome (sem diferenciar maiúsculas) ou cria. */
async function acharOuCriarUsina(tx: Tx, nome: string, extras?: { latitude: number | null; longitude: number | null }) {
  const existente = await tx.usina.findFirst({ where: { nome: { equals: nome, mode: "insensitive" } } });
  if (existente) {
    if (extras && existente.latitude === null && existente.longitude === null && extras.latitude !== null && extras.longitude !== null) {
      return tx.usina.update({ where: { id: existente.id }, data: { latitude: extras.latitude, longitude: extras.longitude } });
    }
    return existente;
  }
  return tx.usina.create({
    data: { nome: nome.slice(0, 120), latitude: extras?.latitude ?? null, longitude: extras?.longitude ?? null },
  });
}

async function usuarioValido(tx: Tx, id: number | null): Promise<number | null> {
  if (id === null) return null;
  const u = await tx.usuario.findUnique({ where: { id }, select: { id: true } });
  return u ? u.id : null;
}

async function criarImportacao(tx: Tx, meta: MetaArquivo, tipo: "PORTAL_INVERSOR" | "CURVA_IV", usinaId: number) {
  return tx.importacao.create({
    data: {
      nomeArquivo: meta.nomeArquivo.slice(0, 255),
      tipo,
      hashArquivo: meta.hashArquivo,
      tamanhoBytes: meta.tamanhoBytes,
      usinaId,
      usuarioId: await usuarioValido(tx, meta.usuarioId),
    },
  });
}

/** Lista "importação nº X (arquivo Y, em DD/MM/AAAA)" para as mensagens. */
async function descreverImportacoes(tx: Tx, ids: number[]): Promise<string[]> {
  if (!ids.length) return [];
  const imps = await tx.importacao.findMany({ where: { id: { in: ids } }, orderBy: { id: "asc" } });
  return imps.map((i) => `Importação nº ${i.id}: arquivo "${i.nomeArquivo}", em ${fmtData(i.criadoEm, true)}.`);
}

// =============================================================================
// PORTAL DO INVERSOR
// =============================================================================

export async function gravarPortal(tx: Tx, dados: DadosPortal, meta: MetaArquivo): Promise<Gravado> {
  const avisos = [...dados.avisos];
  const usina = await acharOuCriarUsina(tx, dados.usinaNome);

  // Inversores do arquivo (chave: número de série, ou nome se não houver).
  const inversoresArquivo = new Map<string, { nome: string; numeroSerie: string | null }>();
  for (const l of dados.linhas) {
    const chave = l.numeroSerie ?? `nome:${l.inversorNome}`;
    if (!inversoresArquivo.has(chave)) inversoresArquivo.set(chave, { nome: l.inversorNome, numeroSerie: l.numeroSerie });
  }

  const idInversor = new Map<string, number>();
  for (const [chave, inv] of inversoresArquivo) {
    let registro = inv.numeroSerie
      ? await tx.inversor.findUnique({ where: { numeroSerie: inv.numeroSerie }, include: { usina: true } })
      : null;
    if (registro && registro.usinaId !== usina.id) {
      throw new ErroEtapa(
        "dados",
        `O inversor de número de série ${inv.numeroSerie} já está cadastrado em outra usina ("${registro.usina.nome}").`,
        [`Neste arquivo ele aparece na usina "${usina.nome}" com o nome "${inv.nome}".`],
        "Confira se o arquivo é da usina certa. Se o inversor mudou de usina, desfaça as importações antigas dele no Histórico antes de importar este arquivo.",
      );
    }
    if (!registro) {
      const porNome = await tx.inversor.findUnique({
        where: { usinaId_nome: { usinaId: usina.id, nome: inv.nome.slice(0, 60) } },
        include: { usina: true },
      });
      if (porNome && porNome.numeroSerie && inv.numeroSerie && porNome.numeroSerie !== inv.numeroSerie) {
        throw new ErroEtapa(
          "dados",
          `Já existe um inversor chamado "${inv.nome}" nesta usina, mas com outro número de série (${porNome.numeroSerie}).`,
          [`Neste arquivo, "${inv.nome}" tem o número de série ${inv.numeroSerie}.`],
          "Confira se o arquivo é da usina certa. Se o inversor foi trocado, peça ao responsável técnico para ajustar o cadastro antes de importar.",
        );
      }
      if (porNome) {
        registro = porNome;
        if (!porNome.numeroSerie && inv.numeroSerie) {
          await tx.inversor.update({ where: { id: porNome.id }, data: { numeroSerie: inv.numeroSerie } });
        }
      }
    }
    if (!registro) {
      registro = await tx.inversor.create({
        data: { usinaId: usina.id, nome: inv.nome.slice(0, 60), numeroSerie: inv.numeroSerie },
        include: { usina: true },
      });
    }
    idInversor.set(chave, registro.id);
  }

  // Entradas (MPPT) que faltarem.
  const numerosMppt = [...new Set(dados.linhas.flatMap((l) => l.mppts.map((m) => m.numero)))];
  const idEntrada = new Map<string, number>(); // `${inversorId}:${numero}`
  for (const inversorId of new Set(idInversor.values())) {
    for (const numero of numerosMppt) {
      const e = await tx.entradaMppt.upsert({
        where: { inversorId_numero: { inversorId, numero } },
        update: {},
        create: { inversorId, numero },
      });
      idEntrada.set(`${inversorId}:${numero}`, e.id);
    }
  }

  const imp = await criarImportacao(tx, meta, "PORTAL_INVERSOR", usina.id);

  const leiturasInv: Prisma.LeituraInversorCreateManyInput[] = [];
  const leiturasMppt: Prisma.LeituraMpptCreateManyInput[] = [];
  for (const l of dados.linhas) {
    const inversorId = idInversor.get(l.numeroSerie ?? `nome:${l.inversorNome}`)!;
    leiturasInv.push({
      inversorId,
      dataHora: l.dataHora,
      energiaDiaKwh: l.energiaDiaKwh,
      potenciaAcKw: l.potenciaAcKw,
      potenciaDcKw: l.potenciaDcKw,
      tensaoAcV: l.tensaoAcV,
      correnteAcA: l.correnteAcA,
      temperaturaInternaC: l.temperaturaInternaC,
      statusCodigo: l.statusCodigo?.slice(0, 20) ?? null,
      horasEquivalentesDia: l.horasEquivalentesDia,
      importacaoId: imp.id,
    });
    for (const m of l.mppts) {
      if (m.tensaoV === null && m.correnteA === null) continue;
      leiturasMppt.push({
        entradaMpptId: idEntrada.get(`${inversorId}:${m.numero}`)!,
        dataHora: l.dataHora,
        tensaoV: m.tensaoV,
        correnteA: m.correnteA,
        importacaoId: imp.id,
      });
    }
  }

  const novasInv = (await tx.leituraInversor.createMany({ data: leiturasInv, skipDuplicates: true })).count;
  const novasMppt = (await tx.leituraMppt.createMany({ data: leiturasMppt, skipDuplicates: true })).count;
  const repetidasInv = leiturasInv.length - novasInv;
  const repetidasMppt = leiturasMppt.length - novasMppt;

  const horarios = dados.linhas.map((l) => l.dataHora.getTime());
  const inicio = new Date(Math.min(...horarios));
  const fim = new Date(Math.max(...horarios));

  if (novasInv + novasMppt === 0) {
    // Nada novo: todas as leituras já estavam no sistema. Descobre de onde vieram.
    const origens = await tx.leituraInversor.findMany({
      where: { inversorId: { in: [...idInversor.values()] }, dataHora: { gte: inicio, lte: fim }, importacaoId: { not: imp.id } },
      distinct: ["importacaoId"],
      select: { importacaoId: true },
    });
    throw new ErroEtapa(
      "duplicidade",
      "Todas as leituras deste arquivo já estão no sistema. Nada novo para gravar.",
      [
        `O arquivo traz ${plural(leiturasInv.length, "leitura", "leituras")} de ${fmtData(inicio, true)} a ${fmtData(fim, true)}, e todas já existem (mesmo inversor e mesmo horário).`,
        ...(await descreverImportacoes(tx, origens.map((o) => o.importacaoId))),
      ],
      "Não é preciso importar de novo. Se quiser substituir os dados, desfaça a importação anterior no Histórico e envie este arquivo.",
    );
  }

  if (repetidasInv || repetidasMppt) {
    const partes = [];
    if (repetidasInv) partes.push(plural(repetidasInv, "leitura do inversor", "leituras do inversor"));
    if (repetidasMppt) partes.push(plural(repetidasMppt, "leitura de entrada", "leituras de entradas"));
    avisos.push(
      `${juntar(partes)} já ${repetidasInv + repetidasMppt === 1 ? "existia" : "existiam"} no sistema (mesmo horário, vindas de outra importação) e ${repetidasInv + repetidasMppt === 1 ? "foi mantida" : "foram mantidas"} como estava${repetidasInv + repetidasMppt === 1 ? "" : "m"}. Só as leituras novas foram gravadas.`,
    );
  }

  const registros = novasInv + novasMppt;
  await tx.importacao.update({ where: { id: imp.id }, data: { registros, avisos } });

  const nomesInv = [...inversoresArquivo.values()].map((i) => i.nome);
  const dia1 = fmtData(inicio);
  const dia2 = fmtData(fim);
  const periodo = dia1 === dia2 ? dia1 : `${dia1} a ${dia2}`;
  const resumo =
    `Usina ${usina.nome}, ${nomesInv.length === 1 ? "inversor" : "inversores"} ${juntar(nomesInv)}: ` +
    `${plural(novasInv, "leitura do inversor", "leituras do inversor")} e ${plural(novasMppt, "leitura de entradas", "leituras de entradas")} (${periodo}).`;

  return { importacaoId: imp.id, usina: { id: usina.id, nome: usina.nome }, registros, resumo, avisos };
}

// =============================================================================
// CURVA I-V
// =============================================================================

export async function gravarCurva(tx: Tx, dados: DadosCurva, meta: MetaArquivo): Promise<Gravado> {
  const avisos = [...dados.avisos];
  const usina = await acharOuCriarUsina(tx, dados.usinaNome, { latitude: dados.latitude, longitude: dados.longitude });

  const nomeInversor = `Inv${dados.inversorNumero}`;
  const inversor =
    (await tx.inversor.findUnique({ where: { usinaId_nome: { usinaId: usina.id, nome: nomeInversor } } })) ??
    (await tx.inversor.create({ data: { usinaId: usina.id, nome: nomeInversor } }));

  let stringFv = await tx.stringFv.findUnique({
    where: { inversorId_numero: { inversorId: inversor.id, numero: dados.stringNumero } },
  });
  if (!stringFv) {
    stringFv = await tx.stringFv.create({
      data: {
        inversorId: inversor.id,
        numero: dados.stringNumero,
        qtdModulos: dados.qtdModulos,
        fabricanteModulo: dados.fabricanteModulo,
        modeloModulo: dados.modeloModulo,
      },
    });
  } else if (
    (stringFv.qtdModulos === null && dados.qtdModulos !== null) ||
    (stringFv.fabricanteModulo === null && dados.fabricanteModulo) ||
    (stringFv.modeloModulo === null && dados.modeloModulo)
  ) {
    stringFv = await tx.stringFv.update({
      where: { id: stringFv.id },
      data: {
        qtdModulos: stringFv.qtdModulos ?? dados.qtdModulos,
        fabricanteModulo: stringFv.fabricanteModulo ?? dados.fabricanteModulo,
        modeloModulo: stringFv.modeloModulo ?? dados.modeloModulo,
      },
    });
  }

  const descricaoTeste = `${nomeInversor}, string ${dados.stringNumero}, teste de ${fmtData(dados.dataHora, true)}`;
  const existente = await tx.ensaioIv.findUnique({
    where: { stringId_dataHora: { stringId: stringFv.id, dataHora: dados.dataHora } },
  });
  if (existente) {
    throw new ErroEtapa(
      "duplicidade",
      "Este teste de curva I-V já está no sistema (mesma string, mesma data e hora).",
      [`Teste: usina ${usina.nome}, ${descricaoTeste}.`, ...(await descreverImportacoes(tx, [existente.importacaoId]))],
      "Não é preciso importar de novo. Se quiser substituir, desfaça a importação anterior no Histórico e envie este arquivo.",
    );
  }

  const imp = await criarImportacao(tx, meta, "CURVA_IV", usina.id);
  const ensaio = await tx.ensaioIv.create({
    data: {
      stringId: stringFv.id,
      dataHora: dados.dataHora,
      pmaxW: dados.pmax.medido!,
      vmppV: dados.vmpp.medido!,
      imppA: dados.impp.medido!,
      vocV: dados.voc.medido!,
      iscA: dados.isc.medido!,
      pmaxPrevistoW: dados.pmax.previsto,
      vmppPrevistoV: dados.vmpp.previsto,
      imppPrevistoA: dados.impp.previsto,
      vocPrevistoV: dados.voc.previsto,
      iscPrevistoA: dados.isc.previsto,
      desempenhoPct: dados.desempenhoPct,
      fatorForma: dados.fatorForma,
      irradianciaWm2: dados.irradianciaWm2,
      temperaturaModuloC: dados.temperaturaModuloC,
      temperaturaCelulaC: dados.temperaturaCelulaC,
      inclinacaoGraus: dados.inclinacaoGraus,
      identificacaoOrigem: dados.identificacaoOrigem,
      equipamento: dados.equipamento?.slice(0, 60) ?? null,
      importacaoId: imp.id,
    },
  });
  const pontos = await tx.pontoIv.createMany({
    data: dados.pontos.map((p, ordem) => ({ ensaioId: ensaio.id, ordem: ordem + 1, ...p })),
  });

  const registros = 1 + pontos.count;
  await tx.importacao.update({ where: { id: imp.id }, data: { registros, avisos } });

  return {
    importacaoId: imp.id,
    usina: { id: usina.id, nome: usina.nome },
    registros,
    resumo: `Usina ${usina.nome}, ${descricaoTeste}, com ${plural(pontos.count, "ponto", "pontos")} na curva.`,
    avisos,
  };
}
