"use server";

import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { COOKIE_SESSAO, DURACAO_SESSAO_SEG, criarTokenSessao } from "@/lib/sessao";

export type EstadoLogin = { erro?: string; login?: string };

export async function entrar(_estado: EstadoLogin, form: FormData): Promise<EstadoLogin> {
  const login = String(form.get("login") ?? "").trim().toLowerCase();
  const senha = String(form.get("senha") ?? "");
  if (!login || !senha) return { erro: "Informe usuário e senha.", login };

  const usuario = await prisma.usuario.findUnique({ where: { login } });
  const confere = usuario ? await bcrypt.compare(senha, usuario.senhaHash) : false;
  if (!usuario || !confere) return { erro: "Usuário ou senha incorretos.", login };

  const token = await criarTokenSessao({ uid: usuario.id, nome: usuario.nome, login: usuario.login });
  (await cookies()).set(COOKIE_SESSAO, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DURACAO_SESSAO_SEG,
  });
  redirect("/usinas");
}

export async function sair() {
  (await cookies()).delete(COOKIE_SESSAO);
  redirect("/login");
}
