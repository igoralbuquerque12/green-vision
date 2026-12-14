-- CreateEnum
CREATE TYPE "tipo_arquivo" AS ENUM ('PORTAL_INVERSOR', 'CURVA_IV');

-- CreateTable
CREATE TABLE "usuario" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "login" VARCHAR(60) NOT NULL,
    "senha_hash" VARCHAR(100) NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usina" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "cidade" VARCHAR(80),
    "uf" CHAR(2),
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "potencia_kwp" DOUBLE PRECISION,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usina_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inversor" (
    "id" SERIAL NOT NULL,
    "usina_id" INTEGER NOT NULL,
    "nome" VARCHAR(60) NOT NULL,
    "numero_serie" VARCHAR(60),
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inversor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "entrada_mppt" (
    "id" SERIAL NOT NULL,
    "inversor_id" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,

    CONSTRAINT "entrada_mppt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "string_fv" (
    "id" SERIAL NOT NULL,
    "inversor_id" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "entrada_mppt_id" INTEGER,
    "qtd_modulos" INTEGER,
    "fabricante_modulo" VARCHAR(80),
    "modelo_modulo" VARCHAR(80),

    CONSTRAINT "string_fv_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "importacao" (
    "id" SERIAL NOT NULL,
    "nome_arquivo" VARCHAR(255) NOT NULL,
    "tipo" "tipo_arquivo" NOT NULL,
    "hash_arquivo" CHAR(64) NOT NULL,
    "tamanho_bytes" INTEGER NOT NULL,
    "usina_id" INTEGER,
    "usuario_id" INTEGER,
    "registros" INTEGER NOT NULL DEFAULT 0,
    "avisos" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "importacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leitura_inversor" (
    "id" SERIAL NOT NULL,
    "inversor_id" INTEGER NOT NULL,
    "data_hora" TIMESTAMPTZ(0) NOT NULL,
    "energia_dia_kwh" DOUBLE PRECISION,
    "potencia_ac_kw" DOUBLE PRECISION,
    "potencia_dc_kw" DOUBLE PRECISION,
    "tensao_ac_v" DOUBLE PRECISION,
    "corrente_ac_a" DOUBLE PRECISION,
    "temperatura_interna_c" DOUBLE PRECISION,
    "status_codigo" VARCHAR(20),
    "horas_equivalentes_dia" DOUBLE PRECISION,
    "importacao_id" INTEGER NOT NULL,

    CONSTRAINT "leitura_inversor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leitura_mppt" (
    "id" SERIAL NOT NULL,
    "entrada_mppt_id" INTEGER NOT NULL,
    "data_hora" TIMESTAMPTZ(0) NOT NULL,
    "tensao_v" DOUBLE PRECISION,
    "corrente_a" DOUBLE PRECISION,
    "importacao_id" INTEGER NOT NULL,

    CONSTRAINT "leitura_mppt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ensaio_iv" (
    "id" SERIAL NOT NULL,
    "string_id" INTEGER NOT NULL,
    "data_hora" TIMESTAMPTZ(0) NOT NULL,
    "pmax_w" DOUBLE PRECISION NOT NULL,
    "vmpp_v" DOUBLE PRECISION NOT NULL,
    "impp_a" DOUBLE PRECISION NOT NULL,
    "voc_v" DOUBLE PRECISION NOT NULL,
    "isc_a" DOUBLE PRECISION NOT NULL,
    "pmax_previsto_w" DOUBLE PRECISION,
    "vmpp_previsto_v" DOUBLE PRECISION,
    "impp_previsto_a" DOUBLE PRECISION,
    "voc_previsto_v" DOUBLE PRECISION,
    "isc_previsto_a" DOUBLE PRECISION,
    "desempenho_pct" DOUBLE PRECISION,
    "fator_forma" DOUBLE PRECISION,
    "irradiancia_wm2" DOUBLE PRECISION,
    "temperatura_modulo_c" DOUBLE PRECISION,
    "temperatura_celula_c" DOUBLE PRECISION,
    "inclinacao_graus" DOUBLE PRECISION,
    "identificacao_origem" VARCHAR(60),
    "equipamento" VARCHAR(60),
    "importacao_id" INTEGER NOT NULL,

    CONSTRAINT "ensaio_iv_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ponto_iv" (
    "ensaio_id" INTEGER NOT NULL,
    "ordem" INTEGER NOT NULL,
    "tensao_v" DOUBLE PRECISION NOT NULL,
    "corrente_a" DOUBLE PRECISION NOT NULL,
    "potencia_w" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "ponto_iv_pkey" PRIMARY KEY ("ensaio_id","ordem")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuario_login_key" ON "usuario"("login");

-- CreateIndex
CREATE UNIQUE INDEX "usina_nome_key" ON "usina"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "inversor_numero_serie_key" ON "inversor"("numero_serie");

-- CreateIndex
CREATE UNIQUE INDEX "inversor_usina_id_nome_key" ON "inversor"("usina_id", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "entrada_mppt_inversor_id_numero_key" ON "entrada_mppt"("inversor_id", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "string_fv_inversor_id_numero_key" ON "string_fv"("inversor_id", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "importacao_hash_arquivo_key" ON "importacao"("hash_arquivo");

-- CreateIndex
CREATE INDEX "leitura_inversor_importacao_id_idx" ON "leitura_inversor"("importacao_id");

-- CreateIndex
CREATE UNIQUE INDEX "leitura_inversor_inversor_id_data_hora_key" ON "leitura_inversor"("inversor_id", "data_hora");

-- CreateIndex
CREATE INDEX "leitura_mppt_importacao_id_idx" ON "leitura_mppt"("importacao_id");

-- CreateIndex
CREATE UNIQUE INDEX "leitura_mppt_entrada_mppt_id_data_hora_key" ON "leitura_mppt"("entrada_mppt_id", "data_hora");

-- CreateIndex
CREATE INDEX "ensaio_iv_importacao_id_idx" ON "ensaio_iv"("importacao_id");

-- CreateIndex
CREATE UNIQUE INDEX "ensaio_iv_string_id_data_hora_key" ON "ensaio_iv"("string_id", "data_hora");

-- AddForeignKey
ALTER TABLE "inversor" ADD CONSTRAINT "inversor_usina_id_fkey" FOREIGN KEY ("usina_id") REFERENCES "usina"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entrada_mppt" ADD CONSTRAINT "entrada_mppt_inversor_id_fkey" FOREIGN KEY ("inversor_id") REFERENCES "inversor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "string_fv" ADD CONSTRAINT "string_fv_inversor_id_fkey" FOREIGN KEY ("inversor_id") REFERENCES "inversor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "string_fv" ADD CONSTRAINT "string_fv_entrada_mppt_id_fkey" FOREIGN KEY ("entrada_mppt_id") REFERENCES "entrada_mppt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "importacao" ADD CONSTRAINT "importacao_usina_id_fkey" FOREIGN KEY ("usina_id") REFERENCES "usina"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "importacao" ADD CONSTRAINT "importacao_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leitura_inversor" ADD CONSTRAINT "leitura_inversor_inversor_id_fkey" FOREIGN KEY ("inversor_id") REFERENCES "inversor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leitura_inversor" ADD CONSTRAINT "leitura_inversor_importacao_id_fkey" FOREIGN KEY ("importacao_id") REFERENCES "importacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leitura_mppt" ADD CONSTRAINT "leitura_mppt_entrada_mppt_id_fkey" FOREIGN KEY ("entrada_mppt_id") REFERENCES "entrada_mppt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leitura_mppt" ADD CONSTRAINT "leitura_mppt_importacao_id_fkey" FOREIGN KEY ("importacao_id") REFERENCES "importacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ensaio_iv" ADD CONSTRAINT "ensaio_iv_string_id_fkey" FOREIGN KEY ("string_id") REFERENCES "string_fv"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ensaio_iv" ADD CONSTRAINT "ensaio_iv_importacao_id_fkey" FOREIGN KEY ("importacao_id") REFERENCES "importacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ponto_iv" ADD CONSTRAINT "ponto_iv_ensaio_id_fkey" FOREIGN KEY ("ensaio_id") REFERENCES "ensaio_iv"("id") ON DELETE CASCADE ON UPDATE CASCADE;
