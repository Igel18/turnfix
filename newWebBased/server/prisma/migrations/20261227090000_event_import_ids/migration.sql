CREATE TABLE "tfx_veranstaltungen_import_ids" (
    "int_veranstaltungen_import_idsid" SERIAL NOT NULL,
    "int_veranstaltungenid" INTEGER NOT NULL,
    "var_quelle" VARCHAR(64) NOT NULL,
    "var_import_id" VARCHAR(255) NOT NULL,
    "js_metadaten" JSONB,
    "dat_aktualisiert" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tfx_veranstaltungen_import_ids_pkey" PRIMARY KEY ("int_veranstaltungen_import_idsid"),
    CONSTRAINT "tfx_veranstaltungen_import_ids_event_fkey"
      FOREIGN KEY ("int_veranstaltungenid") REFERENCES "tfx_veranstaltungen"("int_veranstaltungenid")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "tfx_veranstaltungen_import_ids_event_source_key"
    ON "tfx_veranstaltungen_import_ids" ("int_veranstaltungenid", "var_quelle");
CREATE INDEX "tfx_veranstaltungen_import_ids_source_external_id_idx"
    ON "tfx_veranstaltungen_import_ids" ("var_quelle", "var_import_id");
