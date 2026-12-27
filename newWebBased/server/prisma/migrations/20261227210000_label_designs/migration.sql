CREATE TABLE "tfx_etiketten_designs" (
  "int_etiketten_designsid" SERIAL NOT NULL,
  "var_name" VARCHAR(100) NOT NULL,
  "js_layout" JSONB NOT NULL,
  CONSTRAINT "tfx_etiketten_designs_pkey" PRIMARY KEY ("int_etiketten_designsid")
);

CREATE UNIQUE INDEX "tfx_etiketten_designs_var_name_key" ON "tfx_etiketten_designs"("var_name");

INSERT INTO "tfx_etiketten_designs" ("var_name", "js_layout")
SELECT 'Standard', '{
  "format": {"width": 48.5, "height": 16.9},
  "mode": "flow",
  "fields": [
    {"id":"name","type":"nameAndNumber","x":0.04,"y":0.06,"width":0.92,"height":0.22,"fontSize":10,"bold":true,"align":"left","text":""},
    {"id":"club","type":"club","x":0.04,"y":0.28,"width":0.92,"height":0.22,"fontSize":8,"bold":false,"align":"left","text":""},
    {"id":"competition","type":"competition","x":0.04,"y":0.50,"width":0.92,"height":0.22,"fontSize":7,"bold":false,"align":"left","text":""},
    {"id":"squad","type":"squad","x":0.04,"y":0.72,"width":0.92,"height":0.22,"fontSize":7,"bold":false,"align":"left","text":""}
  ]
}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM "tfx_etiketten_designs");
