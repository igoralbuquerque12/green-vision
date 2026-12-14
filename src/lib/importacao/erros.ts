// Erro "de etapa": carrega a etapa em que a importação parou e uma
// explicação em linguagem simples. Vira um FalhaImportacao no final.
import { infoEtapa, type FalhaImportacao, type IdEtapa } from "./tipos";

export const MAXIMO_DETALHES = 20;

export class ErroEtapa extends Error {
  constructor(
    public readonly etapa: IdEtapa,
    public readonly motivo: string,
    public readonly detalhes?: string[],
    public readonly comoResolver?: string,
  ) {
    super(motivo);
    this.name = "ErroEtapa";
  }
}

/** Corta listas longas e diz quantos itens ficaram de fora. */
export function limitarDetalhes(lista: string[], maximo = MAXIMO_DETALHES): string[] {
  if (lista.length <= maximo) return lista;
  const resto = lista.length - maximo;
  return [
    ...lista.slice(0, maximo),
    `... e mais ${resto} ${resto === 1 ? "problema" : "problemas"} além destes.`,
  ];
}

export function montarFalha(arquivo: string, erro: ErroEtapa): FalhaImportacao {
  const info = infoEtapa(erro.etapa);
  const falha: FalhaImportacao = {
    ok: false,
    arquivo,
    etapa: erro.etapa,
    numeroEtapa: info.numero,
    nomeEtapa: info.nome,
    motivo: erro.motivo,
  };
  if (erro.detalhes && erro.detalhes.length) falha.detalhes = limitarDetalhes(erro.detalhes);
  if (erro.comoResolver) falha.comoResolver = erro.comoResolver;
  return falha;
}

/** Converte um erro inesperado (banco, bug) numa falha legível. */
export function erroInesperado(etapa: IdEtapa, e: unknown): ErroEtapa {
  const codigo = typeof e === "object" && e !== null && "code" in e ? String((e as { code: unknown }).code) : "";
  const mensagem = e instanceof Error ? e.message : String(e);
  const primeiraLinha = mensagem.split("\n").map((l) => l.trim()).filter(Boolean).pop() ?? mensagem;
  const tecnico = `Detalhe técnico: ${codigo ? codigo + " — " : ""}${primeiraLinha}`.slice(0, 300);

  if (codigo === "P1001" || codigo === "P1002" || /ECONNREFUSED|Can't reach database/i.test(mensagem)) {
    return new ErroEtapa(
      etapa,
      "O banco de dados não respondeu.",
      [tecnico],
      "Aguarde um minuto e tente de novo. Se continuar, avise o responsável técnico: o banco pode estar desligado.",
    );
  }
  if (etapa === "gravacao") {
    return new ErroEtapa(
      etapa,
      "Erro inesperado ao gravar os dados no banco. Nada foi gravado.",
      [tecnico],
      "Tente novamente. Se o erro se repetir, envie este arquivo e esta mensagem ao responsável técnico.",
    );
  }
  return new ErroEtapa(
    etapa,
    "Erro inesperado ao processar o arquivo. Nada foi gravado.",
    [tecnico],
    "Confira se o arquivo é a exportação original (sem edições). Se o erro se repetir, envie o arquivo e esta mensagem ao responsável técnico.",
  );
}
