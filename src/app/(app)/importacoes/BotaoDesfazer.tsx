"use client";

import { useState, useTransition } from "react";
import { desfazer } from "./acoes";
import { classeBotaoPerigo } from "@/components/ui";

type Props = { importacaoId: number; arquivo: string; registros: number };

export default function BotaoDesfazer({ importacaoId, arquivo, registros }: Props) {
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<{ ok: boolean; texto: string } | null>(null);

  function clicar() {
    const confirmado = window.confirm(
      `Desfazer a importação do arquivo "${arquivo}"?\n\n` +
        `Serão apagados os ${registros} registro(s) que vieram deste arquivo. ` +
        `Usinas, inversores e strings que ficarem sem nenhum dado também serão removidos.\n\n` +
        `Esta ação não pode ser revertida. Para ter os dados de volta, será preciso importar o arquivo de novo.`,
    );
    if (!confirmado) return;
    iniciar(async () => {
      const r = await desfazer(importacaoId);
      if (r.ok) {
        const extra = r.cadastrosRemovidos.length ? ` Também removidos: ${r.cadastrosRemovidos.join(", ")}.` : "";
        setMensagem({ ok: true, texto: `Importação desfeita: ${r.registrosApagados} registro(s) apagado(s).${extra}` });
      } else {
        setMensagem({ ok: false, texto: r.motivo });
      }
    });
  }

  if (mensagem?.ok) return <span className="text-sm text-musgo-700">{mensagem.texto}</span>;
  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={clicar} disabled={pendente} className={classeBotaoPerigo}>
        {pendente ? "Desfazendo..." : "Desfazer"}
      </button>
      {mensagem ? <span className="max-w-xs text-right text-xs text-erro-700">{mensagem.texto}</span> : null}
    </div>
  );
}
