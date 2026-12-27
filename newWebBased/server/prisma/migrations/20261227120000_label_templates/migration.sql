CREATE TABLE "tfx_etiketten_vorlagen" (
    "int_etiketten_vorlagenid" SERIAL NOT NULL,
    "var_name" VARCHAR(100) NOT NULL,
    "js_einstellungen" JSONB NOT NULL,

    CONSTRAINT "tfx_etiketten_vorlagen_pkey" PRIMARY KEY ("int_etiketten_vorlagenid")
);

CREATE UNIQUE INDEX "tfx_etiketten_vorlagen_var_name_key" ON "tfx_etiketten_vorlagen"("var_name");
