CREATE TABLE "tfx_etiketten_einstellungen" (
  "int_id" INTEGER NOT NULL,
  "int_standard_vorlagenid" INTEGER,
  "int_standard_designsid" INTEGER,
  "bol_altwerte_uebernommen" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "tfx_etiketten_einstellungen_pkey" PRIMARY KEY ("int_id")
);
