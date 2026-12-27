CREATE TABLE "tfx_disziplinen_import_ids" (
    "int_disziplinen_import_idsid" SERIAL NOT NULL,
    "int_disziplinenid" INTEGER NOT NULL,
    "var_quelle" VARCHAR(64) NOT NULL,
    "var_typ" VARCHAR(64) NOT NULL,
    "var_import_id" VARCHAR(255) NOT NULL,
    CONSTRAINT "tfx_disziplinen_import_ids_pkey" PRIMARY KEY ("int_disziplinen_import_idsid"),
    CONSTRAINT "tfx_disziplinen_import_ids_discipline_fkey" FOREIGN KEY ("int_disziplinenid")
      REFERENCES "tfx_disziplinen"("int_disziplinenid") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "tfx_disziplinen_import_ids_external_key"
    ON "tfx_disziplinen_import_ids" ("var_quelle", "var_typ", "var_import_id");
CREATE INDEX "tfx_disziplinen_import_ids_discipline_idx"
    ON "tfx_disziplinen_import_ids" ("int_disziplinenid");
