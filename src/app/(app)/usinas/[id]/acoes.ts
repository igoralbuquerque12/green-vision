"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/auth";

export type EstadoFormUsina = {
  ok?: boolean;
  mensagem?: string;
  erros?: Record<string, string>;
  /** O que a pessoa digitou, para não perder o texto quando houver erro. */
  digitado?: Record<string, string>;
};

const CAMPOS = ["cidade", "uf", "potenciaKwp", "latitude", "longitude"] as const;

function lerNumero(texto: string): number | null | "invalido" {
  const t = texto.trim();
  if (!t) return null;
  const n = Number(t.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : "invalido";
}

export async function atualizarUsina(_estado: EstadoFormUsina, form: FormData): Promise<EstadoFormUsina> {
  await exigirUsuario();
  const usinaId = Number(form.get("usinaId"));
  if (!Number.isInteger(usinaId) || usinaId <= 0) {
    return { ok: false, mensagem: "Usina inválida. Atualize a página e tente de novo." };
  }
  const erros: Record<string, string> = {};

  const cidade = String(form.get("cidade") ?? "").trim();
  if (cidade.length > 80) erros.cidade = "Use no máximo 80 caracteres.";

  const uf = String(form.get("uf") ?? "").trim().toUpperCase();
  if (uf && !/^[A-Z]{2}$/.test(uf)) erros.uf = "A UF tem 2 letras (ex.: MG).";

  const potencia = lerNumero(String(form.get("potenciaKwp") ?? ""));
  if (potencia === "invalido" || (typeof potencia === "number" && potencia <= 0)) {
    erros.potenciaKwp = "Informe um número maior que zero (ex.: 75 ou 1716,0).";
  }
  const latitude = lerNumero(String(form.get("latitude") ?? ""));
  if (latitude === "invalido" || (typeof latitude === "number" && (latitude < -90 || latitude > 90))) {
    erros.latitude = "A latitude vai de -90 a 90 (ex.: -19,0).";
  }
  const longitude = lerNumero(String(form.get("longitude") ?? ""));
  if (longitude === "invalido" || (typeof longitude === "number" && (longitude < -180 || longitude > 180))) {
    erros.longitude = "A longitude vai de -180 a 180 (ex.: -49,4).";
  }

  if (Object.keys(erros).length > 0) {
    const digitado = Object.fromEntries(CAMPOS.map((c) => [c, String(form.get(c) ?? "")]));
    return { ok: false, mensagem: "Corrija os campos destacados. Nada foi salvo.", erros, digitado };
  }

  try {
    await prisma.usina.update({
      where: { id: usinaId },
      data: {
        cidade: cidade || null,
        uf: uf || null,
        potenciaKwp: potencia as number | null,
        latitude: latitude as number | null,
        longitude: longitude as number | null,
      },
    });
  } catch {
    return { ok: false, mensagem: "Não foi possível salvar. A usina pode ter sido removida. Atualize a página." };
  }

  revalidatePath(`/usinas/${usinaId}`);
  revalidatePath("/usinas");
  return { ok: true, mensagem: "Dados da usina salvos." };
}
