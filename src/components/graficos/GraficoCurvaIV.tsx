"use client";

import {
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { COR_EIXO, COR_GRADE } from "./cores";

type Ponto = { v: number; i: number; p: number };
type Marca = { x: number; y: number; rotulo: string; previsto?: boolean; posicao?: "top" | "right" | "left" | "bottom" };

type Props = {
  pontos: Ponto[];
  /** Pontos marcados sobre a curva de corrente (ex.: máxima potência medida, previstos). */
  marcas: Marca[];
};

const COR_CORRENTE = "#556b2f";
const COR_POTENCIA = "#b07d2b";

/** Curva I-V: corrente × tensão (eixo esquerdo) e potência × tensão (eixo direito). */
export default function GraficoCurvaIV({ pontos, marcas }: Props) {
  const maxV = Math.max(...pontos.map((p) => p.v), ...marcas.map((m) => m.x), 0);
  return (
    <div style={{ width: "100%", height: 400 }}>
      <ResponsiveContainer>
        <ComposedChart data={pontos} margin={{ top: 16, right: 8, bottom: 16, left: 0 }}>
          <CartesianGrid stroke={COR_GRADE} />
          <XAxis
            dataKey="v"
            type="number"
            domain={[0, Math.ceil((maxV * 1.05) / 50) * 50]}
            tick={{ fontSize: 12, fill: COR_EIXO }}
            tickFormatter={(v: number) => v.toLocaleString("pt-BR")}
            label={{ value: "Tensão (V)", position: "insideBottom", offset: -8, fontSize: 12, fill: COR_EIXO }}
          />
          <YAxis
            yAxisId="i"
            tick={{ fontSize: 12, fill: COR_EIXO }}
            width={56}
            tickFormatter={(v: number) => v.toLocaleString("pt-BR")}
            label={{ value: "Corrente (A)", angle: -90, position: "insideLeft", fontSize: 12, fill: COR_EIXO }}
          />
          <YAxis
            yAxisId="p"
            orientation="right"
            tick={{ fontSize: 12, fill: COR_EIXO }}
            width={64}
            tickFormatter={(v: number) => v.toLocaleString("pt-BR")}
            label={{ value: "Potência (kW)", angle: 90, position: "insideRight", fontSize: 12, fill: COR_EIXO }}
          />
          <Tooltip
            labelFormatter={(v) =>
              `Tensão: ${Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} V`
            }
            formatter={(valor, nome) => {
              const n = Number(valor);
              if (nome === "Potência") return [`${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kW`, nome];
              return [`${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} A`, nome];
            }}
          />
          <Legend wrapperStyle={{ fontSize: 13, paddingTop: 12 }} />
          <Line yAxisId="i" dataKey="i" name="Corrente" stroke={COR_CORRENTE} strokeWidth={2} dot={false} isAnimationActive={false} />
          <Line yAxisId="p" dataKey="p" name="Potência" stroke={COR_POTENCIA} strokeWidth={2} dot={false} isAnimationActive={false} />
          {marcas.map((m) => (
            <ReferenceDot
              key={m.rotulo}
              yAxisId="i"
              x={m.x}
              y={m.y}
              r={5}
              fill={m.previsto ? "#ffffff" : COR_CORRENTE}
              stroke={m.previsto ? "#26303a" : "#26303a"}
              strokeWidth={1.5}
              ifOverflow="extendDomain"
              label={{ value: m.rotulo, position: m.posicao ?? "top", offset: 8, fontSize: 11, fill: "#26303a" }}
            />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
