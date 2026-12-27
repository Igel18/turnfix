ALTER TABLE "tfx_personen"
  ADD COLUMN "var_gymnet_id" VARCHAR(255),
  ADD COLUMN "dat_geburtstag" DATE,
  ADD COLUMN "var_geschlecht" VARCHAR(64),
  ADD COLUMN "var_land" VARCHAR(150);

CREATE UNIQUE INDEX "tfx_personen_gymnet_id_key" ON "tfx_personen"("var_gymnet_id");

CREATE TABLE "tfx_veranstaltungen_mitarbeiter" (
  "int_veranstaltungen_mitarbeiterid" SERIAL PRIMARY KEY,
  "int_veranstaltungenid" INTEGER NOT NULL,
  "int_personenid" INTEGER NOT NULL,
  "var_aufgabe" VARCHAR(255),
  CONSTRAINT "tfx_event_staff_event_fkey" FOREIGN KEY ("int_veranstaltungenid")
    REFERENCES "tfx_veranstaltungen"("int_veranstaltungenid") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "tfx_event_staff_person_fkey" FOREIGN KEY ("int_personenid")
    REFERENCES "tfx_personen"("int_personenid") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "tfx_event_staff_event_person_key"
  ON "tfx_veranstaltungen_mitarbeiter"("int_veranstaltungenid", "int_personenid");
CREATE INDEX "tfx_event_staff_person_idx" ON "tfx_veranstaltungen_mitarbeiter"("int_personenid");

CREATE TABLE "tfx_veranstaltungen_mitarbeiter_aufgaben" (
  "int_veranstaltungen_mitarbeiter_aufgabenid" SERIAL PRIMARY KEY,
  "int_veranstaltungen_mitarbeiterid" INTEGER NOT NULL,
  "var_wa_id" VARCHAR(255) NOT NULL,
  "var_wa_nr" VARCHAR(255),
  "var_bezeichnung" VARCHAR(255) NOT NULL,
  "var_kategorie" VARCHAR(255),
  "var_buchung_id" VARCHAR(255) NOT NULL DEFAULT '',
  "txt_lizenzen" TEXT,
  CONSTRAINT "tfx_staff_task_staff_fkey" FOREIGN KEY ("int_veranstaltungen_mitarbeiterid")
    REFERENCES "tfx_veranstaltungen_mitarbeiter"("int_veranstaltungen_mitarbeiterid") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "tfx_staff_task_import_key"
  ON "tfx_veranstaltungen_mitarbeiter_aufgaben"("int_veranstaltungen_mitarbeiterid", "var_wa_id", "var_buchung_id");
