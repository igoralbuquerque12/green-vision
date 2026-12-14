"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { COR_EIXO, COR_GRADE, CORES_SERIES } from "./cores";

export type Serie = { chave: string; nome: string; cor?: string };

type Props = {
  dados: Array<Record<string, number | string | null>>;
  /** Campo usado no eixo horizontal (ex.: "hora"). */
  chaveX: string;
  series: Serie[];
  unidade: string;
  casas?: number;
  altura?: number;
};

/** Gráfico de linhas ao longo do dia (eixo X = hora). */
export default function GraficoLinhas({ dados, chaveX, series, unidade, casas = 1, altura = 260 }: Props) {
  const formatar = (v: unknown) =>
    typeof v === "number"
      ? `${v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })} ${unidade}`
      : "—";
  return (
    <div style={{ width: "100%", height: altura }}>
      <ResponsiveContainer>
        <LineChart data={dados} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={COR_GRADE} vertical={false} />
          <XAxis dataKey={chaveX} tick={{ fontSize: 12, fill: COR_EIXO }} minTickGap={24} />
          <YAxis
            tick={{ fontSize: 12, fill: COR_EIXO }}
            width={56}
            tickFormatter={(v: number) => v.toLocaleString("pt-BR")}
          />
          <Tooltip formatter={(v) => formatar(v)} labelFormatter={(l) => `Horário: ${l}`} />
          <Legend wrapperStyle={{ fontSize: 13 }} />
          {series.map((s, i) => (
            <Line
              key={s.chave}
              type="monotone"
              dataKey={s.chave}
              name={s.nome}
              stroke={s.cor ?? CORES_SERIES[i % CORES_SERIES.length]}
              strokeWidth={2}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
