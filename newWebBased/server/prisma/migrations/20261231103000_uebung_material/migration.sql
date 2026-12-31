ALTER TABLE "tfx_uebungen"
  ADD COLUMN "txt_hinweise" TEXT,
  ADD COLUMN "txt_fehlerkategorien" TEXT,
  ADD COLUMN "txt_uebungsbeschreibung" TEXT,
  ADD COLUMN "int_materialversion" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "tfx_uebungen_material_anlagen" (
  "int_uebungen_material_anlagenid" SERIAL PRIMARY KEY,
  "int_uebungenid" INTEGER NOT NULL,
  "var_typ" VARCHAR(20) NOT NULL,
  "var_dateiname" VARCHAR(255) NOT NULL,
  "var_speichername" VARCHAR(36) NOT NULL,
  "var_inhaltstyp" VARCHAR(20) NOT NULL,
  "int_groesse" INTEGER NOT NULL,
  "dat_erstellt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tfx_uma_typ_check" CHECK ("var_typ" IN ('head', 'description')),
  CONSTRAINT "tfx_uma_uebung_fkey" FOREIGN KEY ("int_uebungenid")
    REFERENCES "tfx_uebungen"("int_uebungenid") ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "tfx_uebungen_material_anlagen_var_speichername_key"
  ON "tfx_uebungen_material_anlagen"("var_speichername");
CREATE INDEX "tfx_uma_uebung_idx" ON "tfx_uebungen_material_anlagen"("int_uebungenid");
CREATE TRIGGER "tfx_uma_loeschung"
  AFTER DELETE ON "tfx_uebungen_material_anlagen"
  FOR EACH ROW EXECUTE FUNCTION "tfx_wertungen_anlage_loeschung_vormerken"();
