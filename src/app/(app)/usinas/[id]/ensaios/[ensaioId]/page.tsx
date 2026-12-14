import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/auth";
import { dataHora, num } from "@/lib/formato";
import { classificarEnsaio, REGRAS } from "@/lib/regras";
import { Cartao, Indicador, LinkTexto, Secao, Titulo } from "@/components/ui";
import EtiquetaClassificacao from "@/components/EtiquetaClassificacao";
import GraficoCurvaIV from "@/components/graficos/GraficoCurvaIV";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string; ensaioId: string }> };

function diferenca(medido: number, previsto: number | null) {
  if (previsto === null || previsto === 0) return null;
  return ((medido - previsto) / previsto) * 100;
}

export default async function PaginaEnsaio({ params }: Props) {
  await exigirUsuario();
  const { id, ensaioId } = await params;
  const usinaId = Number(id);
  const eId = Number(ensaioId);
  if (!Number.isInteger(usinaId) || !Number.isInteger(eId)) notFound();

  const ensaio = await prisma.ensaioIv.findUnique({
    where: { id: eId },
    include: {
      pontos: { orderBy: { ordem: "asc" } },
      stringFv: { include: { inversor: { include: { usina: true } } } },
      importacao: { select: { id: true, nomeArquivo: true, criadoEm: true } },
    },
  });
  if (!ensaio || ensaio.stringFv.inversor.usinaId !== usinaId) notFound();

  const outros = await prisma.ensaioIv.findMany({
    where: { stringId: ensaio.stringId, NOT: { id: ensaio.id } },
    orderBy: { dataHora: "desc" },
    select: { id: true, dataHora: true, desempenhoPct: true, irradianciaWm2: true },
  });

  const str = ensaio.stringFv;
  const inv = str.inversor;
  const usina = inv.usina;
  const { classe, motivo } = classificarEnsaio(ensaio);

  const pontos = ensaio.pontos.map((p) => ({ v: p.tensaoV, i: p.correnteA, p: p.potenciaW / 1000 }));
  const marcas: Array<{ x: number; y: number; rotulo: string; previsto?: boolean; posicao?: "top" | "right" | "left" | "bottom" }> = [
    { x: ensaio.vmppV, y: ensaio.imppA, rotulo: "Máx. potência medida" },
  ];
  if (ensaio.iscPrevistoA !== null) marcas.push({ x: 0, y: ensaio.iscPrevistoA, rotulo: "Isc previsto", previsto: true, posicao: "right" });
  if (ensaio.vmppPrevistoV !== null && ensaio.imppPrevistoA !== null) {
    marcas.push({ x: ensaio.vmppPrevistoV, y: ensaio.imppPrevistoA, rotulo: "Máx. potência prevista", previsto: true });
  }
  if (ensaio.vocPrevistoV !== null) marcas.push({ x: ensaio.vocPrevistoV, y: 0, rotulo: "Voc previsto", previsto: true, posicao: "left" });

  const linhasComparacao = [
    { nome: "Potência máxima (Pmax)", unidade: "kW", medido: ensaio.pmaxW / 1000, previsto: ensaio.pmaxPrevistoW !== null ? ensaio.pmaxPrevistoW / 1000 : null, casas: 2 },
    { nome: "Tensão no ponto de máxima potência (Vmpp)", unidade: "V", medido: ensaio.vmppV, previsto: ensaio.vmppPrevistoV, casas: 1 },
    { nome: "Corrente no ponto de máxima potência (Impp)", unidade: "A", medido: ensaio.imppA, previsto: ensaio.imppPrevistoA, casas: 2 },
    { nome: "Tensão de circuito aberto (Voc)", unidade: "V", medido: ensaio.vocV, previsto: ensaio.vocPrevistoV, casas: 1 },
    { nome: "Corrente de curto-circuito (Isc)", unidade: "A", medido: ensaio.iscA, previsto: ensaio.iscPrevistoA, casas: 2 },
  ];

  return (
    <>
      <div className="mb-2 text-sm">
        <LinkTexto href="/usinas">Usinas</LinkTexto> <span className="text-suave">/</span>{" "}
        <LinkTexto href={`/usinas/${usina.id}#testes`}>{usina.nome}</LinkTexto>{" "}
        <span className="text-suave">/ {inv.nome} / S{str.numero}</span>
      </div>
      <Titulo
        sub={`Teste de curva I-V em ${dataHora(ensaio.dataHora)}${str.qtdModulos ? ` · ${str.qtdModulos} módulos` : ""}${
          str.modeloModulo ? ` · ${[str.fabricanteModulo, str.modeloModulo].filter(Boolean).join(" ")}` : ""
        }`}
      >
        String S{str.numero} do inversor {inv.nome}
      </Titulo>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Indicador rotulo="Desempenho" valor={num(ensaio.desempenhoPct, 1)} unidade="%" />
        <Indicador rotulo="Potência medida" valor={num(ensaio.pmaxW / 1000, 2)} unidade="kW" />
        <Indicador rotulo="Fator de forma" valor={num(ensaio.fatorForma, 2)} />
        <Indicador rotulo="Irradiância no teste" valor={num(ensaio.irradianciaWm2, 0)} unidade="W/m²" />
      </div>

      <Cartao className="mb-8">
        <div className="flex flex-wrap items-center gap-3">
          <EtiquetaClassificacao classe={classe} />
          <span>{motivo}</span>
        </div>
        {classe === "suspeita" ? (
          <p className="mt-2 text-sm text-suave">
            Recomenda-se repetir o teste com sol forte e estável (acima de {REGRAS.irradianciaMinima} W/m², sem nuvens
            passando).
          </p>
        ) : null}
      </Cartao>

      <Secao titulo="Curva medida">
        <Cartao>
          {pontos.length > 0 ? (
            <GraficoCurvaIV pontos={pontos} marcas={marcas} />
          ) : (
            <p className="text-suave">Este teste não tem pontos de curva gravados.</p>
          )}
          <p className="mt-2 text-xs text-suave">
            Linha verde: corrente (eixo da esquerda). Linha marrom: potência (eixo da direita). Pontos vazados são os
            valores que o equipamento previu para as condições do teste; o ponto cheio é a máxima potência medida.
          </p>
        </Cartao>
      </Secao>

      <Secao titulo="Medido × previsto">
        <div className="overflow-x-auto rounded-md border border-borda">
          <table className="tabela">
            <thead>
              <tr>
                <th>Grandeza</th>
                <th className="num">Medido</th>
                <th className="num">Previsto</th>
                <th className="num">Diferença (%)</th>
              </tr>
            </thead>
            <tbody>
              {linhasComparacao.map((l) => {
                const d = diferenca(l.medido, l.previsto);
                return (
                  <tr key={l.nome}>
                    <td>{l.nome}</td>
                    <td className="num">{num(l.medido, l.casas)} {l.unidade}</td>
                    <td className="num">{l.previsto !== null ? `${num(l.previsto, l.casas)} ${l.unidade}` : "—"}</td>
                    <td className={`num ${d !== null && d < -10 ? "font-semibold text-erro-700" : ""}`}>
                      {d !== null ? `${d > 0 ? "+" : ""}${num(d, 1)}` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Secao>

      <div className="grid grid-cols-1 gap-x-6 lg:grid-cols-2">
        <Secao titulo="Condições no momento do teste">
          <div className="overflow-x-auto rounded-md border border-borda">
            <table className="tabela">
              <tbody>
                <tr><td>Irradiância (sol sobre as placas)</td><td className="num">{num(ensaio.irradianciaWm2, 0)} W/m²</td></tr>
                <tr><td>Temperatura do módulo (termopar)</td><td className="num">{num(ensaio.temperaturaModuloC, 1)} °C</td></tr>
                <tr><td>Temperatura da célula (estimada)</td><td className="num">{num(ensaio.temperaturaCelulaC, 1)} °C</td></tr>
                <tr><td>Inclinação das placas</td><td className="num">{num(ensaio.inclinacaoGraus, 1)}°</td></tr>
              </tbody>
            </table>
          </div>
        </Secao>
        <Secao titulo="Origem do dado">
          <div className="overflow-x-auto rounded-md border border-borda">
            <table className="tabela">
              <tbody>
                <tr><td>Arquivo</td><td className="break-all">{ensaio.importacao.nomeArquivo}</td></tr>
                <tr><td>Importado em</td><td>{dataHora(ensaio.importacao.criadoEm)} (importação nº {ensaio.importacao.id})</td></tr>
                <tr><td>Identificação no arquivo</td><td>{ensaio.identificacaoOrigem ?? "—"}</td></tr>
                <tr><td>Equipamento</td><td>{ensaio.equipamento ?? "—"}</td></tr>
              </tbody>
            </table>
          </div>
        </Secao>
      </div>

      <Secao titulo="Outros testes desta string">
        {outros.length === 0 ? (
          <p className="text-sm text-suave">Esta string só tem este teste.</p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-borda">
            <table className="tabela">
              <thead>
                <tr><th>Data e hora</th><th className="num">Irradiância (W/m²)</th><th className="num">Desempenho (%)</th><th>Situação</th></tr>
              </thead>
              <tbody>
                {outros.map((o) => {
                  const c = classificarEnsaio(o);
                  return (
                    <tr key={o.id}>
                      <td><LinkTexto href={`/usinas/${usina.id}/ensaios/${o.id}`}>{dataHora(o.dataHora)}</LinkTexto></td>
                      <td className="num">{num(o.irradianciaWm2, 0)}</td>
                      <td className="num">{num(o.desempenhoPct, 1)}</td>
                      <td><EtiquetaClassificacao classe={c.classe} motivo={c.motivo} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Secao>
    </>
  );
}
