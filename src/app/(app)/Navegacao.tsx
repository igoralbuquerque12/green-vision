"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITENS = [
  { href: "/usinas", rotulo: "Usinas" },
  { href: "/importar", rotulo: "Importar planilhas" },
  { href: "/importacoes", rotulo: "Histórico de importações" },
];

export default function Navegacao() {
  const caminho = usePathname();
  return (
    <nav className="flex gap-1">
      {ITENS.map((item) => {
        const ativo = caminho === item.href || caminho.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-md px-3 py-1.5 text-sm ${
              ativo ? "bg-musgo-700 text-white" : "text-musgo-50 hover:bg-musgo-700/60"
            }`}
          >
            {item.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
