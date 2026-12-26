ALTER TABLE "tfx_wertungen" ALTER COLUMN "var_riege" TYPE VARCHAR(100);
ALTER TABLE "tfx_mannschaften" ALTER COLUMN "var_riege" TYPE VARCHAR(100);
ALTER TABLE "tfx_riegen_x_disziplinen" ALTER COLUMN "var_riege" TYPE VARCHAR(100);

-- CreateTable
CREATE TABLE "tfx_riegen" (
    "int_riegenid" SERIAL NOT NULL,
    "int_veranstaltungenid" INTEGER NOT NULL,
    "var_name" VARCHAR(100) NOT NULL,
    "int_nummer" INTEGER,
    "int_bereicheid" INTEGER,
    "var_hintergrundfarbe" VARCHAR(7),
    "var_schriftfarbe" VARCHAR(7),

    CONSTRAINT "tfx_riegen_pkey" PRIMARY KEY ("int_riegenid")
);

-- CreateIndex
CREATE UNIQUE INDEX "tfx_riegen_int_veranstaltungenid_var_name_key" ON "tfx_riegen"("int_veranstaltungenid", "var_name");

-- Preserve names already used by individual scores, teams and device assignments.
INSERT INTO "tfx_riegen" ("int_veranstaltungenid", "var_name")
SELECT "int_veranstaltungenid", "var_riege"
FROM (
    SELECT wk."int_veranstaltungenid", w."var_riege"
    FROM "tfx_wertungen" w
    JOIN "tfx_wettkaempfe" wk ON wk."int_wettkaempfeid" = w."int_wettkaempfeid"
    UNION
    SELECT wk."int_veranstaltungenid", m."var_riege"
    FROM "tfx_mannschaften" m
    JOIN "tfx_wettkaempfe" wk ON wk."int_wettkaempfeid" = m."int_wettkaempfeid"
    UNION
    SELECT rd."int_veranstaltungenid", rd."var_riege"
    FROM "tfx_riegen_x_disziplinen" rd
) AS squads
JOIN "tfx_veranstaltungen" event USING ("int_veranstaltungenid")
WHERE "var_riege" IS NOT NULL AND BTRIM("var_riege") <> '';

-- Legacy API paths and imports still write squad names directly to these tables.
-- Persist each newly used name in the same transaction, without changing settings.
CREATE FUNCTION "turnfix_register_competition_squad"() RETURNS trigger AS $$
BEGIN
    IF NEW."var_riege" IS NOT NULL AND BTRIM(NEW."var_riege") <> '' THEN
        INSERT INTO "tfx_riegen" ("int_veranstaltungenid", "var_name")
        SELECT wk."int_veranstaltungenid", NEW."var_riege"
        FROM "tfx_wettkaempfe" wk
        JOIN "tfx_veranstaltungen" event USING ("int_veranstaltungenid")
        WHERE wk."int_wettkaempfeid" = NEW."int_wettkaempfeid"
        ON CONFLICT ("int_veranstaltungenid", "var_name")
        DO UPDATE SET "var_name" = EXCLUDED."var_name";
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "turnfix_register_score_squad"
AFTER INSERT OR UPDATE OF "var_riege", "int_wettkaempfeid" ON "tfx_wertungen"
FOR EACH ROW EXECUTE FUNCTION "turnfix_register_competition_squad"();

CREATE TRIGGER "turnfix_register_team_squad"
AFTER INSERT OR UPDATE OF "var_riege", "int_wettkaempfeid" ON "tfx_mannschaften"
FOR EACH ROW EXECUTE FUNCTION "turnfix_register_competition_squad"();

CREATE FUNCTION "turnfix_register_device_squad"() RETURNS trigger AS $$
BEGIN
    IF NEW."var_riege" IS NOT NULL AND BTRIM(NEW."var_riege") <> '' THEN
        INSERT INTO "tfx_riegen" ("int_veranstaltungenid", "var_name")
        SELECT event."int_veranstaltungenid", NEW."var_riege"
        FROM "tfx_veranstaltungen" event
        WHERE event."int_veranstaltungenid" = NEW."int_veranstaltungenid"
        ON CONFLICT ("int_veranstaltungenid", "var_name")
        DO UPDATE SET "var_name" = EXCLUDED."var_name";
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "turnfix_register_device_squad"
AFTER INSERT OR UPDATE OF "var_riege", "int_veranstaltungenid" ON "tfx_riegen_x_disziplinen"
FOR EACH ROW EXECUTE FUNCTION "turnfix_register_device_squad"();

CREATE FUNCTION "turnfix_register_moved_competition_squads"() RETURNS trigger AS $$
BEGIN
    IF NEW."int_veranstaltungenid" IS DISTINCT FROM OLD."int_veranstaltungenid" THEN
        INSERT INTO "tfx_riegen" ("int_veranstaltungenid", "var_name")
        SELECT NEW."int_veranstaltungenid", names."var_riege"
        FROM (
            SELECT "var_riege" FROM "tfx_wertungen" WHERE "int_wettkaempfeid" = NEW."int_wettkaempfeid"
            UNION
            SELECT "var_riege" FROM "tfx_mannschaften" WHERE "int_wettkaempfeid" = NEW."int_wettkaempfeid"
        ) names
        JOIN "tfx_veranstaltungen" event ON event."int_veranstaltungenid" = NEW."int_veranstaltungenid"
        WHERE names."var_riege" IS NOT NULL AND BTRIM(names."var_riege") <> ''
        ON CONFLICT ("int_veranstaltungenid", "var_name")
        DO UPDATE SET "var_name" = EXCLUDED."var_name";
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "turnfix_register_moved_competition_squads"
AFTER UPDATE OF "int_veranstaltungenid" ON "tfx_wettkaempfe"
FOR EACH ROW EXECUTE FUNCTION "turnfix_register_moved_competition_squads"();
