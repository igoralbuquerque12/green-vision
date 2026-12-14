// Sessão do usuário: um cookie assinado (JWT) com id, nome e login.
// Arquivo sem "server-only" porque também é usado pelo proxy.
import { SignJWT, jwtVerify } from "jose";

export const COOKIE_SESSAO = "gv_sessao";
export const DURACAO_SESSAO_SEG = 60 * 60 * 24 * 7; // 7 dias

export type DadosSessao = { uid: number; nome: string; login: string };

function chave() {
  const segredo = process.env.SESSION_SECRET;
  if (!segredo || segredo.length < 32) {
    throw new Error("SESSION_SECRET ausente ou curto demais (mínimo 32 caracteres).");
  }
  return new TextEncoder().encode(segredo);
}

export async function criarTokenSessao(dados: DadosSessao): Promise<string> {
  return new SignJWT({ nome: dados.nome, login: dados.login })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(dados.uid))
    .setIssuedAt()
    .setExpirationTime(`${DURACAO_SESSAO_SEG}s`)
    .sign(chave());
}

export async function lerTokenSessao(token: string | undefined): Promise<DadosSessao | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, chave(), { algorithms: ["HS256"] });
    const uid = Number(payload.sub);
    if (!Number.isInteger(uid)) return null;
    return { uid, nome: String(payload.nome ?? ""), login: String(payload.login ?? "") };
  } catch {
    return null;
  }
}
