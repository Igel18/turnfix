ALTER TABLE "tfx_teilnehmer" ADD COLUMN "var_gymnet_id" VARCHAR(255);
CREATE UNIQUE INDEX "tfx_teilnehmer_gymnet_id_key" ON "tfx_teilnehmer"("var_gymnet_id");
