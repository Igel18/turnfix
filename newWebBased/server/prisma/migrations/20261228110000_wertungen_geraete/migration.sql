ALTER TABLE "tfx_wettkaempfe"
  ADD COLUMN "bol_uebungsstufe" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "tfx_wertungen_geraete" (
  "int_wertungen_geraeteid" SERIAL PRIMARY KEY,
  "int_wertungenid" INTEGER NOT NULL,
  "int_disziplinenid" INTEGER NOT NULL,
  "int_statusid" INTEGER,
  "var_uebungsstufe" VARCHAR(100),
  "txt_uebungsaufzeichnung" TEXT,
  "int_version" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "tfx_wg_wertung_fkey" FOREIGN KEY ("int_wertungenid")
    REFERENCES "tfx_wertungen"("int_wertungenid") ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT "tfx_wg_disziplin_fkey" FOREIGN KEY ("int_disziplinenid")
    REFERENCES "tfx_disziplinen"("int_disziplinenid") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "tfx_wg_status_fkey" FOREIGN KEY ("int_statusid")
    REFERENCES "tfx_status"("int_statusid") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "tfx_wg_wertung_disziplin_key"
  ON "tfx_wertungen_geraete"("int_wertungenid", "int_disziplinenid");
CREATE INDEX "tfx_wg_disziplin_idx" ON "tfx_wertungen_geraete"("int_disziplinenid");
CREATE INDEX "tfx_wg_status_idx" ON "tfx_wertungen_geraete"("int_statusid");

CREATE TABLE "tfx_wertungen_anlagen" (
  "int_wertungen_anlagenid" SERIAL PRIMARY KEY,
  "int_wertungen_geraeteid" INTEGER NOT NULL,
  "var_dateiname" VARCHAR(255) NOT NULL,
  "var_speichername" VARCHAR(36) NOT NULL,
  "int_groesse" INTEGER NOT NULL,
  "dat_erstellt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tfx_wa_geraet_fkey" FOREIGN KEY ("int_wertungen_geraeteid")
    REFERENCES "tfx_wertungen_geraete"("int_wertungen_geraeteid") ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "tfx_wertungen_anlagen_var_speichername_key"
  ON "tfx_wertungen_anlagen"("var_speichername");
CREATE INDEX "tfx_wa_geraet_idx" ON "tfx_wertungen_anlagen"("int_wertungen_geraeteid");

CREATE TABLE "tfx_wertungen_anlagen_loeschungen" (
  "int_wertungen_anlagen_loeschungenid" SERIAL PRIMARY KEY,
  "var_speichername" VARCHAR(36) NOT NULL,
  "dat_erstellt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "dat_faellig" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "tfx_wertungen_anlagen_loeschungen_var_speichername_key"
  ON "tfx_wertungen_anlagen_loeschungen"("var_speichername");

CREATE FUNCTION "tfx_wertungen_anlage_loeschung_vormerken"() RETURNS TRIGGER AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(746329105206::bigint);
  INSERT INTO "tfx_wertungen_anlagen_loeschungen" ("var_speichername")
    VALUES (OLD."var_speichername")
    ON CONFLICT ("var_speichername") DO UPDATE SET "dat_faellig" = CURRENT_TIMESTAMP;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "tfx_wertungen_anlage_loeschung"
  AFTER DELETE ON "tfx_wertungen_anlagen"
  FOR EACH ROW EXECUTE FUNCTION "tfx_wertungen_anlage_loeschung_vormerken"();
