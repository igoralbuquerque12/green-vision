// Componentes visuais simples e reutilizáveis.
import Link from "next/link";
import type { ReactNode } from "react";

export function Titulo({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold text-texto">{children}</h1>
      {sub ? <p className="mt-1 text-suave">{sub}</p> : null}
    </div>
  );
}

export function Secao({ titulo, children, acao }: { titulo: ReactNode; children: ReactNode; acao?: ReactNode }) {
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-end justify-between gap-4">
        <h2 className="text-lg font-semibold">{titulo}</h2>
        {acao}
      </div>
      {children}
    </section>
  );
}

export function Cartao({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-md border border-borda bg-white p-4 ${className}`}>{children}</div>;
}

/** Um número em destaque com legenda (ex.: "504,5 kWh — Energia do dia"). */
export function Indicador({ rotulo, valor, unidade }: { rotulo: string; valor: ReactNode; unidade?: string }) {
  return (
    <div className="rounded-md border border-borda bg-white px-4 py-3">
      <div className="text-sm text-suave">{rotulo}</div>
      <div className="mt-1 text-xl font-semibold">
        {valor}
        {unidade ? <span className="ml-1 text-sm font-normal text-suave">{unidade}</span> : null}
      </div>
    </div>
  );
}

export const classeBotao =
  "inline-flex items-center justify-center rounded-md bg-musgo-600 px-4 py-2 text-sm font-medium text-white hover:bg-musgo-700 disabled:cursor-not-allowed disabled:opacity-50";
export const classeBotaoSecundario =
  "inline-flex items-center justify-center rounded-md border border-musgo-300 bg-white px-4 py-2 text-sm font-medium text-musgo-800 hover:bg-musgo-50 disabled:cursor-not-allowed disabled:opacity-50";
export const classeBotaoPerigo =
  "inline-flex items-center justify-center rounded-md border border-erro-700/40 bg-white px-3 py-1.5 text-sm font-medium text-erro-700 hover:bg-erro-50 disabled:cursor-not-allowed disabled:opacity-50";
export const classeCampo =
  "w-full rounded-md border border-borda bg-white px-3 py-2 text-sm outline-none focus:border-musgo-500 focus:ring-2 focus:ring-musgo-100";
export const classeLink = "text-musgo-700 underline-offset-2 hover:underline";

export function LinkTexto({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={classeLink}>
      {children}
    </Link>
  );
}

type Tom = "verde" | "amarelo" | "vermelho" | "cinza";
const TONS: Record<Tom, string> = {
  verde: "bg-musgo-100 text-musgo-800",
  amarelo: "bg-alerta-50 text-alerta-700",
  vermelho: "bg-erro-50 text-erro-700",
  cinza: "bg-gray-100 text-gray-700",
};

export function Etiqueta({ tom, children, title }: { tom: Tom; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${TONS[tom]}`}>
      {children}
    </span>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-dashed border-borda p-6 text-center text-suave">{children}</div>;
}
