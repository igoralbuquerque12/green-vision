import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_SESSAO, lerTokenSessao, type DadosSessao } from "./sessao";

/** Usuário logado, ou null. */
export async function obterUsuario(): Promise<DadosSessao | null> {
  const token = (await cookies()).get(COOKIE_SESSAO)?.value;
  return lerTokenSessao(token);
}

/** Usuário logado; se não houver, manda para a tela de login. */
export async function exigirUsuario(): Promise<DadosSessao> {
  const usuario = await obterUsuario();
  if (!usuario) redirect("/login");
  return usuario;
}
