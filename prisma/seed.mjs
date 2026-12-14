// Cria (ou atualiza) o usuário administrador a partir do .env:
//   ADMIN_NOME, ADMIN_LOGIN, ADMIN_SENHA
// Rodar: npm run db:seed  (no Docker roda sozinho a cada inicialização)
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const nome = (process.env.ADMIN_NOME || "Administrador").trim();
const login = (process.env.ADMIN_LOGIN || "").trim().toLowerCase();
const senha = process.env.ADMIN_SENHA || "";

if (!login || !senha) {
  console.error("[seed] Defina ADMIN_LOGIN e ADMIN_SENHA no .env.");
  process.exit(1);
}
if (senha.length < 8) {
  console.error("[seed] ADMIN_SENHA precisa ter pelo menos 8 caracteres.");
  process.exit(1);
}

const senhaHash = await bcrypt.hash(senha, 10);
const usuario = await prisma.usuario.upsert({
  where: { login },
  update: { nome, senhaHash },
  create: { nome, login, senhaHash },
});
console.log(`[seed] Usuário "${usuario.login}" pronto (id ${usuario.id}).`);
await prisma.$disconnect();
