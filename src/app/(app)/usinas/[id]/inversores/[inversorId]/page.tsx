import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/auth";
import { data, hora, limitesDoDia, num } from "@/lib/formato";
import { Cartao, Indicador, LinkTexto, Secao, Titulo, Vazio } from "@/components/ui";
import GraficoLinhas from "@/components/graficos/GraficoLinhas";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string; inversorId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const max = (valores: Array<number | null>) => {
  const v = valores.filter((x): x is number => x !== null);
  return v.length ? Math.max(...v) : null;
};

export default async function PaginaInversor({ params, searchParams }: Props) {
  await exigirUsuario();
  const { id, inversorId } = await params;
  const sp = await searchParams;
  const usinaId = Number(id);
  const invId = Number(inversorId);
  if (!Number.isInteger(usinaId) || !Number.isInteger(invId)) notFound();

  const inversor = await prisma.inversor.findFirst({
    where: { id: invId, usinaId },
    include: { usina: true, entradas: { orderBy: { numero: "asc" } } },
  });
  if (!inversor) notFound();

  // Dias com leituras (no horário de Brasília), do mais recente para o mais antigo.
  const dias = (
    await prisma.$queryRaw<{ dia: string }[]>`
      SELECT DISTINCT to_char(data_hora AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD') AS dia
      FROM leitura_inversor WHERE inversor_id = ${invId} ORDER BY dia DESC`
  ).map((d) => d.dia);

  const cabecalho = (
    <>
      <div className="mb-2 text-sm">
        <LinkTexto href="/usinas">Usinas</LinkTexto> <span className="text-suave">/</span>{" "}
        <LinkTexto href={`/usinas/${usinaId}`}>{inversor.usina.nome}</LinkTexto>{" "}
        <span className="text-suave">/ {inversor.nome}</span>
      </div>
      <Titulo sub={inversor.numeroSerie ? `Número de série ${inversor.numeroSerie}` : "Número de série não informado"}>
        Inversor {inversor.nome}
      </Titulo>
    </>
  );

  if (dias.length === 0) {
    return (
      <>
        {cabecalho}
        <Vazio>Este inversor ainda não tem leituras do portal de monitoramento.</Vazio>
      </>
    );
  }

  const diaPedido = typeof sp.dia === "string" ? sp.dia : null;
  const dia = diaPedido && dias.includes(diaPedido) ? diaPedido : dias[0];
  const { inicio, fim } = limitesDoDia(dia);

  const [leituras, leiturasMppt] = await Promise.all([
    prisma.leituraInversor.findMany({
      where: { inversorId: invId, dataHora: { gte: inicio, lt: fim } },
      orderBy: { dataHora: "asc" },
    }),
    prisma.leituraMppt.findMany({
      where: { entradaMppt: { inversorId: invId }, dataHora: { gte: inicio, lt: fim } },
      orderBy: { dataHora: "asc" },
      include: { entradaMppt: { select: { numero: true } } },
    }),
  ]);

  // Entradas que aparecem neste dia.
  const numerosEntradas = [...new Set(leiturasMppt.map((l) => l.entradaMppt.numero))].sort((a, b) => a - b);

  // Junta tudo por horário.
  type Linha = {
    instante: Date;
    hora: string;
    energiaAcumulada: number | null;
    energiaIntervalo: number | null;
    potenciaAc: number | null;
    potenciaDc: number | null;
    temperatura: number | null;
    entradas: Record<number, { v: number | null; a: number | null; kw: number | null }>;
  };
  const porHorario = new Map<number, Linha>();
  for (const l of leituras) {
    porHorario.set(l.dataHora.getTime(), {
      instante: l.dataHora,
      hora: hora(l.dataHora),
      energiaAcumulada: l.energiaDiaKwh,
      energiaIntervalo: null,
      potenciaAc: l.potenciaAcKw,
      potenciaDc: l.potenciaDcKw,
      temperatura: l.temperaturaInternaC,
      entradas: {},
    });
  }
  for (const m of leiturasMppt) {
    const chave = m.dataHora.getTime();
    let linha = porHorario.get(chave);
    if (!linha) {
      linha = {
        instante: m.dataHora,
        hora: hora(m.dataHora),
        energiaAcumulada: null,
        energiaIntervalo: null,
        potenciaAc: null,
        potenciaDc: null,
        temperatura: null,
        entradas: {},
      };
      porHorario.set(chave, linha);
    }
    const kw = m.tensaoV !== null && m.correnteA !== null ? (m.tensaoV * m.correnteA) / 1000 : null;
    linha.entradas[m.entradaMppt.numero] = { v: m.tensaoV, a: m.correnteA, kw };
  }
  const linhas = [...porHorario.values()].sort((a, b) => a.instante.getTime() - b.instante.getTime());

  // Energia do intervalo = acumulado atual - acumulado anterior.
  let anterior: number | null = null;
  for (const l of linhas) {
    if (l.energiaAcumulada !== null) {
      l.energiaIntervalo = anterior === null ? l.energiaAcumulada : Math.max(0, l.energiaAcumulada - anterior);
      anterior = l.energiaAcumulada;
    }
  }

  // Indicadores do dia.
  const energiaDia = max(leituras.map((l) => l.energiaDiaKwh));
  const potenciaAcMax = max(leituras.map((l) => l.potenciaAcKw));
  const horasEquiv = max(leituras.map((l) => l.horasEquivalentesDia));
  const temperaturaMax = max(leituras.map((l) => l.temperaturaInternaC));

  // As entradas presentes explicam quanto da potência CC total?
  const razoes: number[] = [];
  for (const l of linhas) {
    if (l.potenciaDc !== null && l.potenciaDc > 1 && numerosEntradas.length > 0) {
      const soma = numerosEntradas.reduce((s, n) => s + (l.entradas[n]?.kw ?? 0), 0);
      razoes.push(soma / l.potenciaDc);
    }
  }
  razoes.sort((a, b) => a - b);
  const razaoMediana = razoes.length ? razoes[Math.floor(razoes.length / 2)] : null;

  // Dados dos gráficos.
  const dadosPotencia = linhas.map((l) => ({ hora: l.hora, ac: l.potenciaAc, dc: l.potenciaDc }));
  const dadosEnergia = linhas.map((l) => ({ hora: l.hora, energia: l.energiaAcumulada }));
  const dadosTensao = linhas.map((l) => {
    const o: Record<string, number | string | null> = { hora: l.hora };
    for (const n of numerosEntradas) o[`e${n}`] = l.entradas[n]?.v ?? null;
    return o;
  });
  const dadosCorrente = linhas.map((l) => {
    const o: Record<string, number | string | null> = { hora: l.hora };
    for (const n of numerosEntradas) o[`e${n}`] = l.entradas[n]?.a ?? null;
    return o;
  });
  const seriesEntradas = numerosEntradas.map((n) => ({ chave: `e${n}`, nome: `Entrada ${n}` }));
  const temPotencia = leituras.some((l) => l.potenciaAcKw !== null || l.potenciaDcKw !== null);

  return (
    <>
      {cabecalho}

      <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-suave">Dia:</span>
        {dias.map((d) => (
          <Link
            key={d}
            href={`/usinas/${usinaId}/inversores/${invId}?dia=${d}`}
            className={`rounded-md border px-3 py-1 ${d === dia ? "border-musgo-600 bg-musgo-600 text-white" : "border-borda hover:bg-musgo-50"}`}
          >
            {data(new Date(`${d}T12:00:00-03:00`))}
          </Link>
        ))}
      </div>

      <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Indicador rotulo="Energia gerada no dia" valor={num(energiaDia, 1)} unidade="kWh" />
        <Indicador rotulo="Potência AC máxima" valor={num(potenciaAcMax, 1)} unidade="kW" />
        <Indicador rotulo="Horas equivalentes de sol pleno" valor={num(horasEquiv, 2)} unidade="h" />
        <Indicador rotulo="Temperatura interna máxima" valor={num(temperaturaMax, 1)} unidade="°C" />
      </div>

      {razaoMediana !== null && razaoMediana < 0.8 ? (
        <div className="mb-8 rounded-md border border-alerta-700/30 bg-alerta-50 px-4 py-3 text-sm text-alerta-700">
          As {numerosEntradas.length} entradas presentes no arquivo somam {num(razaoMediana * 100, 0)}% da potência CC
          total do inversor. A exportação do portal provavelmente não traz todas as entradas deste inversor. Vale pedir
          uma exportação com todas as entradas.
        </div>
      ) : null}

      {temPotencia ? (
        <Secao titulo="Potência ao longo do dia (kW)">
          <Cartao>
            <GraficoLinhas
              dados={dadosPotencia}
              chaveX="hora"
              unidade="kW"
              casas={2}
              series={[
                { chave: "ac", nome: "Potência AC (saída para a rede)" },
                { chave: "dc", nome: "Potência CC (entrada das placas)" },
              ]}
            />
            <p className="mt-2 text-xs text-suave">
              Cada ponto é o valor naquele instante, não a média do intervalo. Quedas bruscas costumam ser nuvens.
            </p>
          </Cartao>
        </Secao>
      ) : null}

      <Secao titulo="Energia acumulada no dia (kWh)">
        <Cartao>
          <GraficoLinhas
            dados={dadosEnergia}
            chaveX="hora"
            unidade="kWh"
            series={[{ chave: "energia", nome: "Energia acumulada" }]}
          />
        </Cartao>
      </Secao>

      {seriesEntradas.length > 0 ? (
        <div className="grid grid-cols-1 gap-x-6 lg:grid-cols-2">
          <Secao titulo="Tensão por entrada (V)">
            <Cartao>
              <GraficoLinhas dados={dadosTensao} chaveX="hora" unidade="V" series={seriesEntradas} />
            </Cartao>
          </Secao>
          <Secao titulo="Corrente por entrada (A)">
            <Cartao>
              <GraficoLinhas dados={dadosCorrente} chaveX="hora" unidade="A" series={seriesEntradas} />
            </Cartao>
          </Secao>
        </div>
      ) : null}

      <Secao titulo="Leituras do dia">
        <p className="mb-3 text-sm text-suave">
          O portal envia a energia acumulada desde o início do dia. A coluna “Energia no intervalo” é calculada pelo
          sistema: a diferença entre uma leitura e a anterior. A potência de cada entrada é tensão × corrente.
        </p>
        <div className="overflow-x-auto rounded-md border border-borda">
          <table className="tabela compacta">
            <thead>
              <tr>
                <th>Horário</th>
                <th className="num">Energia acumulada (kWh)</th>
                <th className="num">Energia no intervalo (kWh)</th>
                <th className="num">Potência AC (kW)</th>
                <th className="num">Potência CC (kW)</th>
                <th className="num">Temp. interna (°C)</th>
                {numerosEntradas.map((n) => (
                  <th key={n} className="num">
                    Entrada {n}
                    <br />
                    <span className="font-normal">V · A · kW</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.instante.getTime()}>
                  <td>{l.hora}</td>
                  <td className="num">{num(l.energiaAcumulada, 1)}</td>
                  <td className="num">{num(l.energiaIntervalo, 1)}</td>
                  <td className="num">{num(l.potenciaAc, 2)}</td>
                  <td className="num">{num(l.potenciaDc, 2)}</td>
                  <td className="num">{num(l.temperatura, 1)}</td>
                  {numerosEntradas.map((n) => {
                    const e = l.entradas[n];
                    return (
                      <td key={n} className="num whitespace-nowrap">
                        {e ? `${num(e.v, 1)} · ${num(e.a, 1)} · ${num(e.kw, 2)}` : "—"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Secao>
      <p className="text-xs text-suave">Horários no fuso de Brasília.</p>
    </>
  );
}
