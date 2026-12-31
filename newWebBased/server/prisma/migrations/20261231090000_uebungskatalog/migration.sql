CREATE TABLE "tfx_uebungsprogramme" (
  "int_uebungsprogrammid" SERIAL PRIMARY KEY,
  "var_name" VARCHAR(150) NOT NULL,
  "bol_verwendet" BOOLEAN NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX "tfx_uebungsprogramme_var_name_key" ON "tfx_uebungsprogramme"("var_name");

CREATE TABLE "tfx_uebungen" (
  "int_uebungenid" SERIAL PRIMARY KEY,
  "int_uebungsprogrammid" INTEGER NOT NULL,
  "int_disziplinenid" INTEGER NOT NULL,
  "var_stufe" VARCHAR(100) NOT NULL,
  "rel_maximalpunktzahl" DECIMAL(8,3),
  "bol_verwendet" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "tfx_ueb_programm_fkey" FOREIGN KEY ("int_uebungsprogrammid") REFERENCES "tfx_uebungsprogramme"("int_uebungsprogrammid") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "tfx_ueb_disziplin_fkey" FOREIGN KEY ("int_disziplinenid") REFERENCES "tfx_disziplinen"("int_disziplinenid") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "tfx_ueb_programm_disziplin_stufe_key" ON "tfx_uebungen"("int_uebungsprogrammid", "int_disziplinenid", "var_stufe");
CREATE INDEX "tfx_ueb_disziplin_idx" ON "tfx_uebungen"("int_disziplinenid");

CREATE TABLE "tfx_uebungen_bilder" (
  "int_uebungen_bilderid" SERIAL PRIMARY KEY,
  "int_uebungenid" INTEGER NOT NULL,
  "var_dateiname" VARCHAR(255) NOT NULL,
  "var_speichername" VARCHAR(36) NOT NULL,
  "var_inhaltstyp" VARCHAR(20) NOT NULL,
  "int_groesse" INTEGER NOT NULL,
  "dat_erstellt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tfx_ueb_bild_uebung_fkey" FOREIGN KEY ("int_uebungenid") REFERENCES "tfx_uebungen"("int_uebungenid") ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "tfx_uebungen_bilder_var_speichername_key" ON "tfx_uebungen_bilder"("var_speichername");
CREATE INDEX "tfx_ueb_bild_uebung_idx" ON "tfx_uebungen_bilder"("int_uebungenid");
CREATE TRIGGER "tfx_uebungen_bild_loeschung"
  AFTER DELETE ON "tfx_uebungen_bilder"
  FOR EACH ROW EXECUTE FUNCTION "tfx_wertungen_anlage_loeschung_vormerken"();

CREATE TABLE "tfx_wettkampf_uebungsprogramme" (
  "int_wettkampf_uebungsprogrammid" SERIAL PRIMARY KEY,
  "int_wettkaempfeid" INTEGER NOT NULL,
  "int_disziplinenid" INTEGER NOT NULL,
  "int_uebungsprogrammid" INTEGER NOT NULL,
  CONSTRAINT "tfx_wup_wettkampf_fkey" FOREIGN KEY ("int_wettkaempfeid") REFERENCES "tfx_wettkaempfe"("int_wettkaempfeid") ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT "tfx_wup_disziplin_fkey" FOREIGN KEY ("int_disziplinenid") REFERENCES "tfx_disziplinen"("int_disziplinenid") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "tfx_wup_programm_fkey" FOREIGN KEY ("int_uebungsprogrammid") REFERENCES "tfx_uebungsprogramme"("int_uebungsprogrammid") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "tfx_wup_wettkampf_disziplin_key" ON "tfx_wettkampf_uebungsprogramme"("int_wettkaempfeid", "int_disziplinenid");
CREATE INDEX "tfx_wup_disziplin_idx" ON "tfx_wettkampf_uebungsprogramme"("int_disziplinenid");
CREATE INDEX "tfx_wup_programm_idx" ON "tfx_wettkampf_uebungsprogramme"("int_uebungsprogrammid");

ALTER TABLE "tfx_wertungen_geraete" ADD COLUMN "int_uebungenid" INTEGER;
ALTER TABLE "tfx_wertungen_geraete" ADD CONSTRAINT "tfx_wg_uebung_fkey" FOREIGN KEY ("int_uebungenid") REFERENCES "tfx_uebungen"("int_uebungenid") ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE INDEX "tfx_wg_uebung_idx" ON "tfx_wertungen_geraete"("int_uebungenid");

CREATE FUNCTION "tfx_uebungsprogramm_verwendung_merken"() RETURNS trigger AS $$
BEGIN
  UPDATE "tfx_uebungsprogramme" SET "bol_verwendet" = true
    WHERE "int_uebungsprogrammid" = NEW."int_uebungsprogrammid";
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "tfx_wup_verwendung_merken"
  AFTER INSERT OR UPDATE OF "int_uebungsprogrammid" ON "tfx_wettkampf_uebungsprogramme"
  FOR EACH ROW EXECUTE FUNCTION "tfx_uebungsprogramm_verwendung_merken"();

CREATE FUNCTION "tfx_uebung_verwendung_merken"() RETURNS trigger AS $$
BEGIN
  IF NEW."int_uebungenid" IS NOT NULL THEN
    UPDATE "tfx_uebungen" SET "bol_verwendet" = true
      WHERE "int_uebungenid" = NEW."int_uebungenid";
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "tfx_wg_uebung_verwendung_merken"
  AFTER INSERT OR UPDATE OF "int_uebungenid" ON "tfx_wertungen_geraete"
  FOR EACH ROW EXECUTE FUNCTION "tfx_uebung_verwendung_merken"();
