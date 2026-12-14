import Link from "next/link";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/auth";
import { dataHora } from "@/lib/formato";
import { ROTULO_TIPO } from "@/lib/importacao/tipos";
import { LinkTexto, Titulo, Vazio, classeBotao } from "@/components/ui";
import BotaoDesfazer from "./BotaoDesfazer";

export const dynamic = "force-dynamic";

export default async function PaginaImportacoes() {
  await exigirUsuario();
  const importacoes = await prisma.importacao.findMany({
    orderBy: { criadoEm: "desc" },
    include: {
      usina: { select: { id: true, nome: true } },
      usuario: { select: { nome: true } },
    },
  });

  return (
    <>
      <Titulo sub="Cada arquivo importado com sucesso aparece aqui. Desfazer apaga todos os dados que vieram daquele arquivo.">
        Histórico de importações
      </Titulo>

      {importacoes.length === 0 ? (
        <Vazio>
          <p className="mb-4">Nenhum arquivo importado ainda.</p>
          <Link href="/importar" className={classeBotao}>Importar planilhas</Link>
        </Vazio>
      ) : (
        <div className="overflow-x-auto rounded-md border border-borda">
          <table className="tabela">
            <thead>
              <tr>
                <th>Data e hora</th>
                <th>Arquivo</th>
                <th>Tipo</th>
                <th>Usina</th>
                <th className="num">Registros</th>
                <th>Por</th>
                <th>Observações</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {importacoes.map((imp) => (
                <tr key={imp.id}>
                  <td className="whitespace-nowrap">{dataHora(imp.criadoEm)}</td>
                  <td className="max-w-xs break-all">{imp.nomeArquivo}</td>
                  <td className="whitespace-nowrap">{ROTULO_TIPO[imp.tipo]}</td>
                  <td>{imp.usina ? <LinkTexto href={`/usinas/${imp.usina.id}`}>{imp.usina.nome}</LinkTexto> : "—"}</td>
                  <td className="num">{imp.registros.toLocaleString("pt-BR")}</td>
                  <td>{imp.usuario?.nome ?? "—"}</td>
                  <td className="max-w-sm">
                    {imp.avisos.length === 0 ? (
                      <span className="text-suave">nenhuma</span>
                    ) : (
                      <details>
                        <summary className="cursor-pointer text-musgo-700">{imp.avisos.length} observação(ões)</summary>
                        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
                          {imp.avisos.map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </td>
                  <td className="text-right">
                    <BotaoDesfazer importacaoId={imp.id} arquivo={imp.nomeArquivo} registros={imp.registros} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
