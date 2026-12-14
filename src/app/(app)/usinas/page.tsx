import Link from "next/link";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/auth";
import { dataHora, num } from "@/lib/formato";
import { LinkTexto, Titulo, Vazio, classeBotao } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function PaginaUsinas() {
  await exigirUsuario();
  const usinas = await prisma.usina.findMany({
    orderBy: { nome: "asc" },
    include: { _count: { select: { inversores: true } } },
  });

  const linhas = await Promise.all(
    usinas.map(async (u) => {
      const [stringsTestadas, ultimaLeitura, ultimoTeste] = await Promise.all([
        prisma.stringFv.count({ where: { inversor: { usinaId: u.id }, ensaios: { some: {} } } }),
        prisma.leituraInversor.aggregate({ where: { inversor: { usinaId: u.id } }, _max: { dataHora: true } }),
        prisma.ensaioIv.aggregate({ where: { stringFv: { inversor: { usinaId: u.id } } }, _max: { dataHora: true } }),
      ]);
      return {
        ...u,
        stringsTestadas,
        ultimaLeitura: ultimaLeitura._max.dataHora,
        ultimoTeste: ultimoTeste._max.dataHora,
      };
    }),
  );

  return (
    <>
      <Titulo sub="Usinas cadastradas. Elas são criadas automaticamente quando você importa a primeira planilha de cada uma.">
        Usinas
      </Titulo>

      {linhas.length === 0 ? (
        <Vazio>
          <p className="mb-4">Nenhuma usina cadastrada ainda.</p>
          <Link href="/importar" className={classeBotao}>Importar planilhas</Link>
        </Vazio>
      ) : (
        <div className="overflow-x-auto rounded-md border border-borda">
          <table className="tabela">
            <thead>
              <tr>
                <th>Usina</th>
                <th>Cidade / UF</th>
                <th className="num">Potência (kWp)</th>
                <th className="num">Inversores</th>
                <th className="num">Strings testadas</th>
                <th>Última leitura do portal</th>
                <th>Último teste de curva I-V</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((u) => (
                <tr key={u.id}>
                  <td className="font-medium">
                    <LinkTexto href={`/usinas/${u.id}`}>{u.nome}</LinkTexto>
                  </td>
                  <td>{u.cidade ? `${u.cidade}${u.uf ? ` / ${u.uf}` : ""}` : u.uf ?? <span className="text-suave">não informado</span>}</td>
                  <td className="num">{u.potenciaKwp !== null ? num(u.potenciaKwp, 1) : "—"}</td>
                  <td className="num">{u._count.inversores}</td>
                  <td className="num">{u.stringsTestadas}</td>
                  <td>{u.ultimaLeitura ? dataHora(u.ultimaLeitura) : <span className="text-suave">sem leituras</span>}</td>
                  <td>{u.ultimoTeste ? dataHora(u.ultimoTeste) : <span className="text-suave">sem testes</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
