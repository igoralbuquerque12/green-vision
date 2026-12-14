"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  ETAPAS,
  EXTENSOES_ACEITAS,
  TAMANHO_MAXIMO_BYTES,
  infoEtapa,
  type FalhaImportacao,
  type ResultadoImportacao,
} from "@/lib/importacao/tipos";
import { classeBotao, classeBotaoSecundario, classeLink } from "@/components/ui";

type Situacao = "aguardando" | "enviando" | "importado" | "falhou";
type Item = {
  id: number;
  arquivo: File;
  caminho: string;
  situacao: Situacao;
  resultado?: ResultadoImportacao;
  sessaoExpirada?: boolean;
};

function aceito(nome: string) {
  const n = nome.toLowerCase();
  return EXTENSOES_ACEITAS.some((ext) => n.endsWith(ext));
}

function tamanho(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

function falhaLocal(
  arquivo: string,
  motivo: string,
  comoResolver?: string,
  detalhes?: string[],
): FalhaImportacao {
  const e = infoEtapa("recebimento");
  return { ok: false, arquivo, etapa: "recebimento", numeroEtapa: e.numero, nomeEtapa: e.nome, motivo, comoResolver, detalhes };
}

/** Lê arquivos de dentro de pastas arrastadas (recursivo). */
async function lerEntrada(entrada: FileSystemEntry, prefixo: string): Promise<Array<{ arquivo: File; caminho: string }>> {
  if (entrada.isFile) {
    const arquivo = await new Promise<File>((ok, erro) => (entrada as FileSystemFileEntry).file(ok, erro));
    return [{ arquivo, caminho: prefixo + arquivo.name }];
  }
  if (entrada.isDirectory) {
    const leitor = (entrada as FileSystemDirectoryEntry).createReader();
    const filhos: FileSystemEntry[] = [];
    // readEntries devolve em lotes; repetir até vir vazio.
    for (;;) {
      const lote = await new Promise<FileSystemEntry[]>((ok, erro) => leitor.readEntries(ok, erro));
      if (lote.length === 0) break;
      filhos.push(...lote);
    }
    const partes = await Promise.all(filhos.map((f) => lerEntrada(f, `${prefixo}${entrada.name}/`)));
    return partes.flat();
  }
  return [];
}

export default function Importador() {
  const [itens, setItens] = useState<Item[]>([]);
  const [ignorados, setIgnorados] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [atual, setAtual] = useState(0);
  const [totalEnvio, setTotalEnvio] = useState(0);
  const [arrastando, setArrastando] = useState(false);
  const [concluiu, setConcluiu] = useState(false);
  const proximoId = useRef(1);
  const inputArquivos = useRef<HTMLInputElement>(null);
  const inputPasta = useRef<HTMLInputElement>(null);

  function adicionar(lista: Array<{ arquivo: File; caminho: string }>) {
    const validos = lista.filter((l) => aceito(l.arquivo.name));
    const fora = lista.filter((l) => !aceito(l.arquivo.name)).map((l) => l.caminho);
    setIgnorados((atuais) => [...atuais, ...fora]);
    setConcluiu(false);
    setItens((atuais) => [
      ...atuais,
      ...validos.map((l) => ({ id: proximoId.current++, arquivo: l.arquivo, caminho: l.caminho, situacao: "aguardando" as const })),
    ]);
  }

  function aoEscolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivos = Array.from(e.target.files ?? []);
    adicionar(arquivos.map((a) => ({ arquivo: a, caminho: a.webkitRelativePath || a.name })));
    e.target.value = "";
  }

  async function aoSoltar(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setArrastando(false);
    if (enviando) return;
    // As entradas precisam ser lidas antes de qualquer "await".
    const entradas = Array.from(e.dataTransfer.items)
      .map((item) => (item.kind === "file" ? item.webkitGetAsEntry() : null))
      .filter((x): x is FileSystemEntry => x !== null);
    if (entradas.length > 0) {
      const partes = await Promise.all(entradas.map((en) => lerEntrada(en, "")));
      adicionar(partes.flat());
    } else {
      adicionar(Array.from(e.dataTransfer.files).map((a) => ({ arquivo: a, caminho: a.name })));
    }
  }

  function atualizar(id: number, mudancas: Partial<Item>) {
    setItens((atuais) => atuais.map((i) => (i.id === id ? { ...i, ...mudancas } : i)));
  }

  async function enviarUm(item: Item): Promise<{ resultado: ResultadoImportacao; sessaoExpirada?: boolean }> {
    const nome = item.arquivo.name;
    if (item.arquivo.size === 0) {
      return { resultado: falhaLocal(nome, "O arquivo está vazio (0 bytes).", "Exporte o arquivo novamente e tente de novo.") };
    }
    if (item.arquivo.size > TAMANHO_MAXIMO_BYTES) {
      return {
        resultado: falhaLocal(
          nome,
          `O arquivo tem ${tamanho(item.arquivo.size)} e o limite é ${tamanho(TAMANHO_MAXIMO_BYTES)}.`,
          "Divida a exportação em períodos menores (por exemplo, um arquivo por mês).",
        ),
      };
    }

    const corpo = new FormData();
    corpo.append("arquivo", item.arquivo, nome);
    let resposta: Response;
    try {
      resposta = await fetch("/api/importar", { method: "POST", body: corpo });
    } catch {
      return {
        resultado: falhaLocal(
          nome,
          "Não foi possível enviar o arquivo ao servidor (falha de conexão).",
          "Verifique sua internet e tente novamente. Se o problema continuar, o servidor pode estar fora do ar.",
        ),
      };
    }

    if (resposta.status === 401) {
      return {
        sessaoExpirada: true,
        resultado: falhaLocal(nome, "Sua sessão expirou. Nenhum dado deste arquivo foi gravado.", "Entre novamente no sistema e reenvie os arquivos que faltaram."),
      };
    }

    const texto = await resposta.text();
    let json: unknown;
    try {
      json = JSON.parse(texto);
    } catch {
      return {
        resultado: falhaLocal(
          nome,
          `O servidor respondeu de forma inesperada (código ${resposta.status}). Nada foi gravado.`,
          resposta.status === 413
            ? "O arquivo é grande demais para o servidor. Divida a exportação em arquivos menores."
            : "Tente novamente em instantes. Se repetir, avise o responsável pelo sistema.",
        ),
      };
    }
    const obj = json as Partial<ResultadoImportacao> & { erro?: string };
    if (typeof obj.ok === "boolean") return { resultado: obj as ResultadoImportacao };
    return {
      resultado: falhaLocal(
        nome,
        obj.erro ?? `O servidor não conseguiu processar o arquivo (código ${resposta.status}).`,
        "Tente novamente. Se repetir, avise o responsável pelo sistema.",
      ),
    };
  }

  async function importarTodos() {
    const fila = itens.filter((i) => i.situacao === "aguardando");
    if (fila.length === 0) return;
    setEnviando(true);
    setConcluiu(false);
    setTotalEnvio(fila.length);
    for (let n = 0; n < fila.length; n++) {
      const item = fila[n];
      setAtual(n + 1);
      atualizar(item.id, { situacao: "enviando" });
      const { resultado, sessaoExpirada } = await enviarUm(item);
      atualizar(item.id, { situacao: resultado.ok ? "importado" : "falhou", resultado, sessaoExpirada });
      if (sessaoExpirada) break; // os próximos falhariam pelo mesmo motivo
    }
    setEnviando(false);
    setConcluiu(true);
  }

  function limpar() {
    setItens([]);
    setIgnorados([]);
    setConcluiu(false);
    setAtual(0);
  }

  const aguardando = itens.filter((i) => i.situacao === "aguardando").length;
  const importados = itens.filter((i) => i.situacao === "importado").length;
  const falharam = itens.filter((i) => i.situacao === "falhou").length;

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!enviando) setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={aoSoltar}
        className={`rounded-md border-2 border-dashed px-6 py-10 text-center ${
          arrastando ? "border-musgo-500 bg-musgo-50" : "border-musgo-200 bg-white"
        }`}
      >
        <p className="mb-1 font-medium">Arraste arquivos ou pastas para cá</p>
        <p className="mb-4 text-sm text-suave">
          Podem ser várias planilhas de uma vez. Ao arrastar uma pasta, o sistema procura as planilhas dentro dela e
          das subpastas.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" className={classeBotaoSecundario} disabled={enviando} onClick={() => inputArquivos.current?.click()}>
            Escolher arquivos
          </button>
          <button type="button" className={classeBotaoSecundario} disabled={enviando} onClick={() => inputPasta.current?.click()}>
            Escolher pasta
          </button>
        </div>
        <input ref={inputArquivos} type="file" multiple accept={EXTENSOES_ACEITAS.join(",")} className="hidden" onChange={aoEscolher} />
        <input
          ref={(el) => {
            inputPasta.current = el;
            if (el) {
              el.setAttribute("webkitdirectory", "");
              el.setAttribute("directory", "");
            }
          }}
          type="file"
          multiple
          className="hidden"
          onChange={aoEscolher}
        />
      </div>

      {ignorados.length > 0 ? (
        <details className="mt-3 text-sm text-suave">
          <summary className="cursor-pointer">
            {ignorados.length} arquivo(s) ignorado(s) por não serem planilhas (.csv, .xlsx ou .xls), como imagens.
          </summary>
          <ul className="mt-2 max-h-40 list-disc overflow-auto pl-6">
            {ignorados.map((c, i) => (
              <li key={i} className="break-all">{c}</li>
            ))}
          </ul>
        </details>
      ) : null}

      {itens.length > 0 ? (
        <div className="mt-6">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <button type="button" className={classeBotao} disabled={enviando || aguardando === 0} onClick={importarTodos}>
              {enviando ? `Enviando ${atual} de ${totalEnvio}...` : `Importar ${aguardando} arquivo(s)`}
            </button>
            <button type="button" className={classeBotaoSecundario} disabled={enviando} onClick={limpar}>
              Limpar lista
            </button>
            <span className="text-sm text-suave">
              {itens.length} na lista · {importados} importado(s) · {falharam} com falha · {aguardando} aguardando
            </span>
          </div>

          {concluiu ? (
            <div
              className={`mb-4 rounded-md border px-4 py-3 text-sm ${
                falharam > 0 ? "border-erro-700/30 bg-erro-50 text-erro-700" : "border-musgo-300 bg-musgo-50 text-musgo-800"
              }`}
            >
              <strong>Importação concluída:</strong> {importados} arquivo(s) importado(s), {falharam} com falha
              {ignorados.length > 0 ? `, ${ignorados.length} ignorado(s)` : ""}.
              {falharam > 0 ? " Veja abaixo, em cada arquivo com falha, a etapa que falhou e o motivo." : ""}
              {importados > 0 ? (
                <>
                  {" "}
                  <Link href="/usinas" className="underline">Ver usinas</Link>
                </>
              ) : null}
            </div>
          ) : null}

          <ul className="space-y-2">
            {itens.map((item) => (
              <ItemArquivo key={item.id} item={item} />
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function ItemArquivo({ item }: { item: Item }) {
  const r = item.resultado;
  return (
    <li className="rounded-md border border-borda bg-white px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="break-all font-medium">{item.caminho}</div>
          <div className="text-xs text-suave">{tamanho(item.arquivo.size)}</div>
        </div>
        <Situacao situacao={item.situacao} />
      </div>

      {r && r.ok ? (
        <div className="mt-3 rounded-md bg-musgo-50 px-3 py-2 text-sm text-musgo-800">
          <div>
            <strong>Importado.</strong> {r.resumo}{" "}
            <span className="text-suave">
              (usina{" "}
              <Link href={`/usinas/${r.usina.id}`} className={classeLink}>
                {r.usina.nome}
              </Link>
              )
            </span>
          </div>
          {r.avisos.length > 0 ? (
            <Lista titulo={`Observações (${r.avisos.length})`} itens={r.avisos} />
          ) : null}
        </div>
      ) : null}

      {r && !r.ok ? (
        <div className="mt-3 rounded-md border border-erro-700/30 bg-erro-50 px-3 py-3 text-sm text-erro-700">
          <div className="font-semibold">
            Falhou na etapa {r.numeroEtapa} de {ETAPAS.length}: {r.nomeEtapa}
          </div>
          <LinhaEtapas falhaEm={r.numeroEtapa} />
          <p className="mt-2 text-base font-medium text-texto">{r.motivo}</p>
          {r.detalhes && r.detalhes.length > 0 ? <Lista titulo="Detalhes" itens={r.detalhes} escuro /> : null}
          {r.comoResolver ? (
            <p className="mt-2 text-texto">
              <strong>Como resolver:</strong> {r.comoResolver}
            </p>
          ) : null}
          {item.sessaoExpirada ? (
            <p className="mt-2">
              <a href="/login" className="font-semibold underline">Entrar novamente</a>
            </p>
          ) : null}
          <p className="mt-2 text-xs">Nada deste arquivo foi gravado.</p>
        </div>
      ) : null}
    </li>
  );
}

function Situacao({ situacao }: { situacao: Situacao }) {
  const estilos: Record<Situacao, [string, string]> = {
    aguardando: ["Aguardando", "bg-gray-100 text-gray-700"],
    enviando: ["Enviando...", "bg-musgo-100 text-musgo-800"],
    importado: ["Importado", "bg-musgo-600 text-white"],
    falhou: ["Falhou", "bg-erro-700 text-white"],
  };
  const [rotulo, classe] = estilos[situacao];
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${classe}`}>{rotulo}</span>;
}

/** As 7 etapas: concluídas, a que falhou e as que nem começaram. */
function LinhaEtapas({ falhaEm }: { falhaEm: number }) {
  return (
    <ol className="mt-2 flex flex-wrap gap-1.5">
      {ETAPAS.map((e, i) => {
        const n = i + 1;
        const classe =
          n < falhaEm
            ? "border-musgo-300 bg-white text-musgo-800"
            : n === falhaEm
              ? "border-erro-700 bg-erro-700 text-white"
              : "border-borda bg-white text-gray-400";
        const marca = n < falhaEm ? "ok" : n === falhaEm ? "falhou" : "não executada";
        return (
          <li key={e.id} title={`${e.nome}: ${marca}`} className={`rounded border px-2 py-0.5 text-xs ${classe}`}>
            {n}. {e.nome}
          </li>
        );
      })}
    </ol>
  );
}

function Lista({ titulo, itens, escuro }: { titulo: string; itens: string[]; escuro?: boolean }) {
  const [todos, setTodos] = useState(false);
  const visiveis = todos ? itens : itens.slice(0, 5);
  return (
    <div className={`mt-2 ${escuro ? "text-texto" : ""}`}>
      <div className="font-medium">{titulo}:</div>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {visiveis.map((t, i) => (
          <li key={i} className="break-words">{t}</li>
        ))}
      </ul>
      {itens.length > 5 ? (
        <button type="button" className="mt-1 text-xs underline" onClick={() => setTodos(!todos)}>
          {todos ? "Mostrar menos" : `Ver todos (${itens.length})`}
        </button>
      ) : null}
    </div>
  );
}
