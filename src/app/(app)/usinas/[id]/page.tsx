import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/auth";
import { data, dataHora, num } from "@/lib/formato";
import { classificarEnsaio, ROTULO_CLASSIFICACAO, type Classificacao } from "@/lib/regras";
import { Cartao, LinkTexto, Secao, Titulo, Vazio, classeLink } from "@/components/ui";
import EtiquetaClassificacao from "@/components/EtiquetaClassificacao";
import FormUsina from "./FormUsina";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const ORDEM_CLASSES: Classificacao[] = ["boa", "atencao", "critica", "suspeita"];

export default async function PaginaUsina({ params, searchParams }: Props) {
  await exigirUsuario();
  const { id } = await params;
  const sp = await searchParams;
  const usinaId = Number(id);
  if (!Number.isInteger(usinaId)) notFound();

  const usina = await prisma.usina.findUnique({
    where: { id: usinaId },
    include: {
      inversores: {
        orderBy: { nome: "asc" },
        include: { _count: { select: { leituras: true } } },
      },
    },
  });
  if (!usina) notFound();

  // Resumo de cada inversor: período das leituras e strings testadas.
  const inversores = await Promise.all(
    usina.inversores.map(async (inv) => {
      const [periodo, stringsTestadas] = await Promise.all([
        prisma.leituraInversor.aggregate({
          where: { inversorId: inv.id },
          _min: { dataHora: true },
          _max: { dataHora: true },
        }),
        prisma.stringFv.count({ where: { inversorId: inv.id, ensaios: { some: {} } } }),
      ]);
      return { ...inv, primeira: periodo._min.dataHora, ultima: periodo._max.dataHora, stringsTestadas };
    }),
  );

  // Teste mais recente de cada string da usina.
  const ensaios = await prisma.ensaioIv.findMany({
    where: { stringFv: { inversor: { usinaId } } },
    orderBy: { dataHora: "desc" },
    select: {
      id: true,
      dataHora: true,
      irradianciaWm2: true,
      pmaxW: true,
      pmaxPrevistoW: true,
      desempenhoPct: true,
      fatorForma: true,
      stringId: true,
      stringFv: { select: { numero: true, inversor: { select: { id: true, nome: true } } } },
    },
  });
  const maisRecente = new Map<number, (typeof ensaios)[number]>();
  for (const e of ensaios) if (!maisRecente.has(e.stringId)) maisRecente.set(e.stringId, e);
  const todosTestes = [...maisRecente.values()].map((e) => ({ ...e, classificacao: classificarEnsaio(e) }));

  const contagem: Record<Classificacao, number> = { boa: 0, atencao: 0, critica: 0, suspeita: 0 };
  for (const t of todosTestes) contagem[t.classificacao.classe]++;

  const filtroInversor = typeof sp.inversor === "string" ? Number(sp.inversor) : null;
  const porDesempenho = sp.ordem === "desempenho";
  const filtroClasse = typeof sp.classe === "string" && sp.classe in contagem ? (sp.classe as Classificacao) : null;

  let testes = todosTestes;
  if (filtroInversor) testes = testes.filter((t) => t.stringFv.inversor.id === filtroInversor);
  if (filtroClasse) testes = testes.filter((t) => t.classificacao.classe === filtroClasse);
  testes = [...testes].sort((a, b) => {
    if (porDesempenho) return (a.desempenhoPct ?? -1) - (b.desempenhoPct ?? -1);
    const ia = a.stringFv.inversor.nome.localeCompare(b.stringFv.inversor.nome, "pt-BR", { numeric: true });
    return ia !== 0 ? ia : a.stringFv.numero - b.stringFv.numero;
  });

  const inversoresComTeste = inversores.filter((i) => i.stringsTestadas > 0);

  // Monta links preservando os filtros atuais.
  const link = (mudancas: Record<string, string | null>) => {
    const q = new URLSearchParams();
    const atual: Record<string, string | null> = {
      inversor: filtroInversor ? String(filtroInversor) : null,
      ordem: porDesempenho ? "desempenho" : null,
      classe: filtroClasse,
      ...mudancas,
    };
    for (const [k, v] of Object.entries(atual)) if (v) q.set(k, v);
    const s = q.toString();
    return `/usinas/${usinaId}${s ? `?${s}` : ""}#testes`;
  };

  const local = [usina.cidade, usina.uf].filter(Boolean).join(" / ");

  return (
    <>
      <div className="mb-2 text-sm">
        <LinkTexto href="/usinas">Usinas</LinkTexto> <span className="text-suave">/ {usina.nome}</span>
      </div>
      <Titulo
        sub={[
          local || "Cidade não informada",
          usina.potenciaKwp !== null ? `${num(usina.potenciaKwp, 1)} kWp` : "potência não informada",
          `${usina.inversores.length} inversor(es)`,
        ].join(" · ")}
      >
        {usina.nome}
      </Titulo>

      <Secao titulo="Dados da usina">
        <Cartao>
          <FormUsina
            usinaId={usina.id}
            valores={{
              cidade: usina.cidade,
              uf: usina.uf,
              potenciaKwp: usina.potenciaKwp,
              latitude: usina.latitude,
              longitude: usina.longitude,
            }}
          />
          <p className="mt-4 text-xs text-suave">
            O nome da usina não pode ser alterado aqui: é por ele que o sistema reconhece a usina quando novas
            planilhas são importadas.
          </p>
        </Cartao>
      </Secao>

      <Secao titulo="Inversores">
        {inversores.length === 0 ? (
          <Vazio>Nenhum inversor cadastrado nesta usina.</Vazio>
        ) : (
          <div className="overflow-x-auto rounded-md border border-borda">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Inversor</th>
                  <th>Número de série</th>
                  <th className="num">Leituras do portal</th>
                  <th>Período das leituras</th>
                  <th className="num">Strings testadas</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {inversores.map((inv) => (
                  <tr key={inv.id}>
                    <td className="font-medium">{inv.nome}</td>
                    <td>{inv.numeroSerie ?? <span className="text-suave">—</span>}</td>
                    <td className="num">{inv._count.leituras}</td>
                    <td>
                      {inv.primeira && inv.ultima
                        ? data(inv.primeira) === data(inv.ultima)
                          ? data(inv.primeira)
                          : `${data(inv.primeira)} a ${data(inv.ultima)}`
                        : <span className="text-suave">sem leituras</span>}
                    </td>
                    <td className="num">{inv.stringsTestadas}</td>
                    <td className="text-right">
                      {inv._count.leituras > 0 ? (
                        <LinkTexto href={`/usinas/${usina.id}/inversores/${inv.id}`}>Ver leituras do dia</LinkTexto>
                      ) : inv.stringsTestadas > 0 ? (
                        <Link href={link({ inversor: String(inv.id) })} className={classeLink}>Ver testes</Link>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Secao>

      {todosTestes.length > 0 ? (
        <section id="testes" className="mb-8">
          <h2 className="mb-1 text-lg font-semibold">Testes de curva I-V das strings</h2>
          <p className="mb-4 text-sm text-suave">
            Mostra o teste mais recente de cada string. Desempenho é a potência medida dividida pela potência que o
            equipamento previu para aquelas condições de sol e temperatura.
          </p>

          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {ORDEM_CLASSES.map((c) => (
              <Link
                key={c}
                href={link({ classe: filtroClasse === c ? null : c })}
                className={`rounded-md border px-4 py-3 ${filtroClasse === c ? "border-musgo-600 bg-musgo-50" : "border-borda bg-white hover:bg-musgo-50"}`}
              >
                <div className="flex items-center justify-between">
                  <EtiquetaClassificacao classe={c} />
                  <span className="text-xl font-semibold">{contagem[c]}</span>
                </div>
                <div className="mt-1 text-xs text-suave">
                  {c === "boa" && "90% ou mais"}
                  {c === "atencao" && "entre 80% e 90%"}
                  {c === "critica" && "abaixo de 80%"}
                  {c === "suspeita" && "teste pouco confiável"}
                </div>
              </Link>
            ))}
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <span className="text-suave">Inversor:</span>
            <Link href={link({ inversor: null })} className={filtroInversor ? classeLink : "font-semibold"}>Todos</Link>
            {inversoresComTeste.map((inv) => (
              <Link
                key={inv.id}
                href={link({ inversor: String(inv.id) })}
                className={filtroInversor === inv.id ? "font-semibold" : classeLink}
              >
                {inv.nome}
              </Link>
            ))}
            <span className="ml-auto">
              {porDesempenho ? (
                <Link href={link({ ordem: null })} className={classeLink}>Ordenar por inversor e string</Link>
              ) : (
                <Link href={link({ ordem: "desempenho" })} className={classeLink}>Ordenar por desempenho (piores primeiro)</Link>
              )}
            </span>
          </div>

          {filtroClasse ? (
            <p className="mb-3 text-sm">
              Mostrando só strings com classificação <strong>{ROTULO_CLASSIFICACAO[filtroClasse]}</strong>.{" "}
              <Link href={link({ classe: null })} className={classeLink}>Mostrar todas</Link>
            </p>
          ) : null}

          {testes.length === 0 ? (
            <Vazio>Nenhum teste com estes filtros.</Vazio>
          ) : (
            <div className="overflow-x-auto rounded-md border border-borda">
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Inversor</th>
                    <th>String</th>
                    <th>Data e hora do teste</th>
                    <th className="num">Irradiância (W/m²)</th>
                    <th className="num">Potência medida (kW)</th>
                    <th className="num">Potência prevista (kW)</th>
                    <th className="num">Desempenho (%)</th>
                    <th className="num">Fator de forma</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {testes.map((t) => (
                    <tr key={t.id}>
                      <td>{t.stringFv.inversor.nome}</td>
                      <td className="font-medium">
                        <LinkTexto href={`/usinas/${usinaId}/ensaios/${t.id}`}>S{t.stringFv.numero}</LinkTexto>
                      </td>
                      <td>{dataHora(t.dataHora)}</td>
                      <td className="num">{num(t.irradianciaWm2, 0)}</td>
                      <td className="num">{num(t.pmaxW / 1000, 2)}</td>
                      <td className="num">{t.pmaxPrevistoW !== null ? num(t.pmaxPrevistoW / 1000, 2) : "—"}</td>
                      <td className="num font-medium">{num(t.desempenhoPct, 1)}</td>
                      <td className="num">{num(t.fatorForma, 2)}</td>
                      <td>
                        <EtiquetaClassificacao classe={t.classificacao.classe} motivo={t.classificacao.motivo} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-xs text-suave">
            Passe o mouse sobre a situação para ver o motivo. Clique na string para ver a curva completa.
          </p>
        </section>
      ) : null}
    </>
  );
}
