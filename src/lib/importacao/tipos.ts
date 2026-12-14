// =============================================================================
// CONTRATO DA IMPORTAÇÃO
// Usado pelo importador (servidor) e pela tela de importação (navegador).
// Não importar nada de servidor aqui: este arquivo vai para o navegador.
// =============================================================================

/** As etapas, na ordem em que acontecem. A tela mostra "Etapa X de 7". */
export const ETAPAS = [
  { id: "recebimento", nome: "Recebimento do arquivo" },
  { id: "leitura", nome: "Leitura do arquivo" },
  { id: "identificacao", nome: "Identificação do tipo de arquivo" },
  { id: "colunas", nome: "Conferência das colunas" },
  { id: "dados", nome: "Validação dos dados" },
  { id: "duplicidade", nome: "Verificação de duplicidade" },
  { id: "gravacao", nome: "Gravação no banco de dados" },
] as const;

export type IdEtapa = (typeof ETAPAS)[number]["id"];

export type TipoArquivo = "PORTAL_INVERSOR" | "CURVA_IV";

export const ROTULO_TIPO: Record<TipoArquivo, string> = {
  PORTAL_INVERSOR: "Portal do inversor",
  CURVA_IV: "Curva I-V",
};

/** Quando a importação falha. Nada é gravado. */
export type FalhaImportacao = {
  ok: false;
  arquivo: string;
  etapa: IdEtapa;
  /** Número da etapa (1 a 7). */
  numeroEtapa: number;
  nomeEtapa: string;
  /** Frase curta e clara: o que deu errado. */
  motivo: string;
  /** Lista opcional de detalhes (ex.: "Linha 14, coluna 'Udc-1(V)': valor 'abc' não é número"). */
  detalhes?: string[];
  /** O que a pessoa pode fazer para resolver. */
  comoResolver?: string;
};

/** Quando a importação dá certo. */
export type SucessoImportacao = {
  ok: true;
  arquivo: string;
  importacaoId: number;
  tipo: TipoArquivo;
  usina: { id: number; nome: string };
  /** Frase curta do que foi gravado (ex.: "48 leituras do inversor e 192 leituras de entradas"). */
  resumo: string;
  /** Total de linhas gravadas nas tabelas de medição. */
  registros: number;
  /** Observações que não impedem a importação (colunas vazias, linhas ignoradas...). */
  avisos: string[];
};

export type ResultadoImportacao = FalhaImportacao | SucessoImportacao;

/** Resultado de desfazer uma importação. */
export type ResultadoDesfazer =
  | { ok: true; arquivo: string; registrosApagados: number; cadastrosRemovidos: string[] }
  | { ok: false; motivo: string };

export function infoEtapa(id: IdEtapa) {
  const i = ETAPAS.findIndex((e) => e.id === id);
  return { numero: i + 1, nome: ETAPAS[i].nome, total: ETAPAS.length };
}

/** Extensões aceitas. */
export const EXTENSOES_ACEITAS = [".csv", ".xlsx", ".xls"];
export const TAMANHO_MAXIMO_BYTES = 20 * 1024 * 1024; // 20 MB por arquivo
