"use server";

import { revalidatePath } from "next/cache";
import { exigirUsuario } from "@/lib/auth";
import { desfazerImportacao } from "@/lib/importacao";
import type { ResultadoDesfazer } from "@/lib/importacao/tipos";

export async function desfazer(importacaoId: number): Promise<ResultadoDesfazer> {
  await exigirUsuario();
  if (!Number.isInteger(importacaoId)) return { ok: false, motivo: "Importação inválida." };
  let resultado: ResultadoDesfazer;
  try {
    resultado = await desfazerImportacao(importacaoId);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    resultado = { ok: false, motivo: `Não foi possível desfazer: ${msg}` };
  }
  revalidatePath("/", "layout");
  return resultado;
}
