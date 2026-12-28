ALTER TABLE "tfx_personen" ADD COLUMN "int_vereineid" INTEGER;

CREATE INDEX "tfx_personen_verein_idx" ON "tfx_personen"("int_vereineid");

ALTER TABLE "tfx_personen" ADD CONSTRAINT "tfx_personen_int_vereineid_fkey"
  FOREIGN KEY ("int_vereineid") REFERENCES "tfx_vereine"("int_vereineid")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "tfx_vereine_import_ids" (
  "int_vereine_import_idsid" SERIAL NOT NULL,
  "int_vereineid" INTEGER NOT NULL,
  "var_quelle" VARCHAR(64) NOT NULL,
  "var_typ" VARCHAR(64) NOT NULL,
  "var_import_id" VARCHAR(255) NOT NULL,
  CONSTRAINT "tfx_vereine_import_ids_pkey" PRIMARY KEY ("int_vereine_import_idsid"),
  CONSTRAINT "tfx_vereine_import_ids_club_fkey" FOREIGN KEY ("int_vereineid")
    REFERENCES "tfx_vereine"("int_vereineid") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "tfx_vereine_import_ids_club_source_type_key"
  ON "tfx_vereine_import_ids"("int_vereineid", "var_quelle", "var_typ");
CREATE INDEX "tfx_vereine_import_ids_lookup_idx"
  ON "tfx_vereine_import_ids"("var_quelle", "var_typ", "var_import_id");
