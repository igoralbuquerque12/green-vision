import { Etiqueta } from "@/components/ui";
import { ROTULO_CLASSIFICACAO, type Classificacao } from "@/lib/regras";

const TOM = { boa: "verde", atencao: "amarelo", critica: "vermelho", suspeita: "cinza" } as const;

export default function EtiquetaClassificacao({ classe, motivo }: { classe: Classificacao; motivo?: string }) {
  return (
    <Etiqueta tom={TOM[classe]} title={motivo}>
      {ROTULO_CLASSIFICACAO[classe]}
    </Etiqueta>
  );
}
