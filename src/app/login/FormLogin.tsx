"use client";

import { useActionState } from "react";
import { entrar, type EstadoLogin } from "./acoes";
import { classeBotao, classeCampo } from "@/components/ui";

export default function FormLogin() {
  const [estado, acao, enviando] = useActionState<EstadoLogin, FormData>(entrar, {});
  return (
    <form action={acao} className="space-y-4">
      <div>
        <label htmlFor="login" className="mb-1 block text-sm font-medium">Usuário</label>
        <input id="login" name="login" autoComplete="username" required defaultValue={estado.login} className={classeCampo} />
      </div>
      <div>
        <label htmlFor="senha" className="mb-1 block text-sm font-medium">Senha</label>
        <input id="senha" name="senha" type="password" autoComplete="current-password" required className={classeCampo} />
      </div>
      {estado.erro ? (
        <p className="rounded-md bg-erro-50 px-3 py-2 text-sm text-erro-700">{estado.erro}</p>
      ) : null}
      <button type="submit" disabled={enviando} className={`${classeBotao} w-full`}>
        {enviando ? "Entrando..." : "Entrar"}
      </button>
    </form>
  );
}
