// POST /api/importar — recebe UM arquivo (campo "arquivo") e devolve o ResultadoImportacao em JSON.
import { NextResponse } from "next/server";
import { obterUsuario } from "@/lib/auth";
import { importarArquivo } from "@/lib/importacao";
import { infoEtapa, type FalhaImportacao } from "@/lib/importacao/tipos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function falhaRecebimento(arquivo: string, motivo: string, comoResolver: string): FalhaImportacao {
  const info = infoEtapa("recebimento");
  return { ok: false, arquivo, etapa: "recebimento", numeroEtapa: info.numero, nomeEtapa: info.nome, motivo, comoResolver };
}

export async function POST(request: Request) {
  const usuario = await obterUsuario();
  if (!usuario) {
    return NextResponse.json({ erro: "Sua sessão expirou. Entre novamente no sistema." }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      falhaRecebimento("(desconhecido)", "O arquivo não chegou completo ao servidor.", "Tente enviar novamente. Se a conexão estiver instável, envie menos arquivos por vez."),
    );
  }

  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File)) {
    return NextResponse.json(
      falhaRecebimento("(nenhum)", "Nenhum arquivo foi enviado.", "Escolha uma planilha (.csv, .xlsx ou .xls) e envie de novo."),
    );
  }

  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const resultado = await importarArquivo({ nome: arquivo.name, bytes }, usuario.uid);
  return NextResponse.json(resultado);
}
