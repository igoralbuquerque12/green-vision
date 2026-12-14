// Regras de classificação das strings (teste de curva I-V).
// Limites em um só lugar para facilitar ajustes.

export const REGRAS = {
  /** Desempenho mínimo para a string ser considerada boa (%). */
  desempenhoBom: 90,
  /** Abaixo disto a string é crítica (%). */
  desempenhoCritico: 80,
  /** Acima disto o resultado é fisicamente improvável (%). */
  desempenhoMaximoPlausivel: 100,
  /** Irradiância mínima para um teste confiável (W/m²). */
  irradianciaMinima: 700,
};

export type Classificacao = "boa" | "atencao" | "critica" | "suspeita";

export const ROTULO_CLASSIFICACAO: Record<Classificacao, string> = {
  boa: "Boa",
  atencao: "Atenção",
  critica: "Crítica",
  suspeita: "Remedir",
};

export function classificarEnsaio(e: {
  desempenhoPct: number | null;
  irradianciaWm2: number | null;
}): { classe: Classificacao; motivo: string } {
  const d = e.desempenhoPct;
  const irr = e.irradianciaWm2;
  if (irr !== null && irr < REGRAS.irradianciaMinima) {
    return {
      classe: "suspeita",
      motivo: `Sol fraco no momento do teste (${Math.round(irr)} W/m², mínimo ${REGRAS.irradianciaMinima}). O resultado não é confiável.`,
    };
  }
  if (d === null) return { classe: "suspeita", motivo: "O arquivo não trouxe o desempenho." };
  if (d > REGRAS.desempenhoMaximoPlausivel) {
    return {
      classe: "suspeita",
      motivo: `Desempenho acima de ${REGRAS.desempenhoMaximoPlausivel}% é improvável. Provavelmente o sol variou durante o teste.`,
    };
  }
  if (d < REGRAS.desempenhoCritico) {
    return { classe: "critica", motivo: `Desempenho abaixo de ${REGRAS.desempenhoCritico}%.` };
  }
  if (d < REGRAS.desempenhoBom) {
    return { classe: "atencao", motivo: `Desempenho entre ${REGRAS.desempenhoCritico}% e ${REGRAS.desempenhoBom}%.` };
  }
  return { classe: "boa", motivo: `Desempenho de ${REGRAS.desempenhoBom}% ou mais.` };
}
