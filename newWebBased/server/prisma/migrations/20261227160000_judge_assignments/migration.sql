CREATE TABLE "tfx_kampfrichter_einteilungen" (
  "int_kampfrichter_einteilungenid" SERIAL PRIMARY KEY,
  "int_veranstaltungen_mitarbeiterid" INTEGER NOT NULL,
  "int_disziplinenid" INTEGER NOT NULL,
  "int_durchgang" SMALLINT NOT NULL CHECK ("int_durchgang" > 0),
  "int_bahn" SMALLINT NOT NULL CHECK ("int_bahn" > 0),
  CONSTRAINT "tfx_judge_assignment_staff_fkey" FOREIGN KEY ("int_veranstaltungen_mitarbeiterid")
    REFERENCES "tfx_veranstaltungen_mitarbeiter"("int_veranstaltungen_mitarbeiterid") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "tfx_judge_assignment_discipline_fkey" FOREIGN KEY ("int_disziplinenid")
    REFERENCES "tfx_disziplinen"("int_disziplinenid") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "tfx_judge_assignment_unique" ON "tfx_kampfrichter_einteilungen"
  ("int_veranstaltungen_mitarbeiterid", "int_durchgang", "int_bahn", "int_disziplinenid");
CREATE INDEX "tfx_judge_assignment_discipline_idx"
  ON "tfx_kampfrichter_einteilungen"("int_disziplinenid");
