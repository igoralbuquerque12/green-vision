import { exigirUsuario } from "@/lib/auth";
import { Titulo } from "@/components/ui";
import Importador from "./Importador";

export const dynamic = "force-dynamic";

export default async function PaginaImportar() {
  await exigirUsuario();
  return (
    <>
      <Titulo>Importar planilhas</Titulo>
      <div className="mb-6 max-w-3xl space-y-1 text-sm text-suave">
        <p>
          O sistema aceita dois tipos de arquivo, em CSV ou Excel (.xlsx, .xls): a <strong>exportação do portal de
          monitoramento do inversor</strong> (leituras ao longo do dia) e os <strong>arquivos de curva I-V do
          Solmetric</strong> (um teste por string).
        </p>
        <p>
          O tipo é reconhecido sozinho. Cada arquivo é conferido antes de gravar: se algo estiver errado, nada dele é
          gravado e o sistema mostra em qual etapa parou e por quê. Um arquivo já importado não entra duas vezes.
        </p>
      </div>
      <Importador />
    </>
  );
}
