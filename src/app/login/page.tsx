import { redirect } from "next/navigation";
import { obterUsuario } from "@/lib/auth";
import FormLogin from "./FormLogin";

export const dynamic = "force-dynamic";

export default async function PaginaLogin() {
  if (await obterUsuario()) redirect("/usinas");
  return (
    <main className="flex min-h-screen items-center justify-center bg-musgo-50 px-4">
      <div className="w-full max-w-sm rounded-md border border-borda bg-white p-8">
        <div className="mb-6">
          <div className="text-2xl font-semibold text-musgo-700">GreenVision</div>
          <div className="text-sm text-suave">Monitoramento de usinas solares</div>
        </div>
        <FormLogin />
      </div>
    </main>
  );
}
