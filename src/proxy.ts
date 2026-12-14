import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO, lerTokenSessao } from "@/lib/sessao";

// Verificação rápida: sem sessão válida, não passa.
// (As páginas e rotas também conferem a sessão por conta própria.)
export async function proxy(request: NextRequest) {
  const sessao = await lerTokenSessao(request.cookies.get(COOKIE_SESSAO)?.value);
  if (sessao) return NextResponse.next();

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json(
      { erro: "Sua sessão expirou. Entre novamente no sistema." },
      { status: 401 },
    );
  }
  const url = new URL("/login", request.url);
  return NextResponse.redirect(url);
}

export const config = {
  // Tudo, exceto a tela de login e os arquivos estáticos.
  matcher: ["/((?!login|_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
