// SÓ PARA TESTES LOCAIS: apaga os dados importados (mantém os usuários).
// Recusa rodar se o banco não for local.
import { prisma } from "@/lib/db";

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  if (!/@(localhost|127\.0\.0\.1):5440\//.test(url)) {
    console.error("Recusado: este script só roda no banco local de desenvolvimento (localhost:5440).");
    process.exit(1);
  }
  await prisma.$executeRawUnsafe(
    "TRUNCATE ponto_iv, ensaio_iv, leitura_mppt, leitura_inversor, importacao, string_fv, entrada_mppt, inversor, usina RESTART IDENTITY CASCADE",
  );
  console.log("Dados importados apagados (usuários mantidos).");
}
main().finally(() => prisma.$disconnect());
