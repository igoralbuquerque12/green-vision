"use client";

import { useActionState } from "react";
import { atualizarUsina, type EstadoFormUsina } from "./acoes";
import { classeBotao, classeCampo } from "@/components/ui";

type Props = {
  usinaId: number;
  valores: {
    cidade: string | null;
    uf: string | null;
    potenciaKwp: number | null;
    latitude: number | null;
    longitude: number | null;
  };
};

function texto(v: number | null) {
  return v === null ? "" : String(v).replace(".", ",");
}

export default function FormUsina({ usinaId, valores }: Props) {
  const [estado, acao, salvando] = useActionState<EstadoFormUsina, FormData>(atualizarUsina, {});
  const erros = estado.erros ?? {};

  const campo = (nome: string, rotulo: string, padrao: string, extra?: { maxLength?: number; placeholder?: string }) => (
    <div>
      <label htmlFor={nome} className="mb-1 block text-sm font-medium">{rotulo}</label>
      <input
        id={nome}
        name={nome}
        defaultValue={estado.digitado?.[nome] ?? padrao}
        maxLength={extra?.maxLength}
        placeholder={extra?.placeholder}
        className={`${classeCampo} ${erros[nome] ? "border-erro-700" : ""}`}
      />
      {erros[nome] ? <p className="mt-1 text-xs text-erro-700">{erros[nome]}</p> : null}
    </div>
  );

  return (
    <form action={acao} className="space-y-4">
      <input type="hidden" name="usinaId" value={usinaId} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">{campo("cidade", "Cidade", valores.cidade ?? "", { maxLength: 80, placeholder: "Ex.: Ituiutaba" })}</div>
        {campo("uf", "UF", valores.uf ?? "", { maxLength: 2, placeholder: "MG" })}
        {campo("potenciaKwp", "Potência (kWp)", texto(valores.potenciaKwp), { placeholder: "Ex.: 75" })}
        <div />
        {campo("latitude", "Latitude", texto(valores.latitude), { placeholder: "Ex.: -19,0" })}
        {campo("longitude", "Longitude", texto(valores.longitude), { placeholder: "Ex.: -49,4" })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={salvando} className={classeBotao}>
          {salvando ? "Salvando..." : "Salvar dados da usina"}
        </button>
        {estado.mensagem ? (
          <span className={`text-sm ${estado.ok ? "text-musgo-700" : "text-erro-700"}`}>{estado.mensagem}</span>
        ) : null}
      </div>
    </form>
  );
}
