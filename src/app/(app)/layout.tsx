import Link from "next/link";
import { exigirUsuario } from "@/lib/auth";
import { sair } from "../login/acoes";
import Navegacao from "./Navegacao";

export const dynamic = "force-dynamic";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const usuario = await exigirUsuario();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-musgo-600 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3">
          <div className="flex items-center gap-6">
            <Link href="/usinas" className="text-lg font-semibold">GreenVision</Link>
            <Navegacao />
          </div>
          <form action={sair} className="flex items-center gap-3 text-sm">
            <span className="text-musgo-100">{usuario.nome}</span>
            <button type="submit" className="rounded-md border border-white/40 px-3 py-1 hover:bg-musgo-700">
              Sair
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>
    </div>
  );
}
