-- CreateTable
CREATE TABLE "tfx_bereiche" (
    "int_bereicheid" SERIAL NOT NULL,
    "var_name" VARCHAR(150),
    "bol_maennlich" BOOLEAN DEFAULT true,
    "bol_weiblich" BOOLEAN DEFAULT true,

    CONSTRAINT "pkx_bereicheid" PRIMARY KEY ("int_bereicheid")
);

-- CreateTable
CREATE TABLE "tfx_disgrp_x_disziplinen" (
    "int_disgrp_x_disziplinenid" SERIAL NOT NULL,
    "int_disziplinen_gruppenid" INTEGER NOT NULL,
    "int_disziplinenid" INTEGER NOT NULL,
    "int_pos" SMALLINT,

    CONSTRAINT "pky_disgrp_x_disziplinen" PRIMARY KEY ("int_disgrp_x_disziplinenid")
);

-- CreateTable
CREATE TABLE "tfx_disziplinen" (
    "int_disziplinenid" SERIAL NOT NULL,
    "int_sportid" INTEGER NOT NULL,
    "var_name" VARCHAR(100),
    "var_kurz1" VARCHAR(6),
    "var_kurz2" VARCHAR(20),
    "var_formel" VARCHAR(300),
    "var_maske" VARCHAR(10),
    "int_versuche" INTEGER DEFAULT 1,
    "var_icon" VARCHAR(50),
    "var_kuerzel" VARCHAR(50),
    "int_berechnung" SMALLINT DEFAULT 2,
    "var_einheit" VARCHAR(5),
    "bol_bahnen" BOOLEAN DEFAULT false,
    "bol_m" BOOLEAN DEFAULT true,
    "bol_w" BOOLEAN DEFAULT true,
    "int_formelid" INTEGER,
    "bol_berechnen" BOOLEAN DEFAULT true,

    CONSTRAINT "pky_disziplinenid" PRIMARY KEY ("int_disziplinenid")
);

-- CreateTable
CREATE TABLE "tfx_disziplinen_felder" (
    "int_disziplinen_felderid" SERIAL NOT NULL,
    "int_disziplinenid" INTEGER NOT NULL,
    "var_name" VARCHAR(15),
    "int_sortierung" SMALLINT,
    "bol_endwert" BOOLEAN DEFAULT true,
    "bol_ausgangswert" BOOLEAN DEFAULT true,
    "int_gruppe" SMALLINT DEFAULT 1,
    "bol_enabled" BOOLEAN DEFAULT true,

    CONSTRAINT "pky_disziplinen_felderid" PRIMARY KEY ("int_disziplinen_felderid")
);

-- CreateTable
CREATE TABLE "tfx_disziplinen_gruppen" (
    "int_disziplinen_gruppenid" SERIAL NOT NULL,
    "var_name" VARCHAR(100),
    "txt_comment" TEXT,

    CONSTRAINT "pky_disziplinen_gruppenid" PRIMARY KEY ("int_disziplinen_gruppenid")
);

-- CreateTable
CREATE TABLE "tfx_formeln" (
    "int_formelid" SERIAL NOT NULL,
    "var_name" VARCHAR(100),
    "var_formel" VARCHAR(200),
    "int_typ" SMALLINT DEFAULT 0,

    CONSTRAINT "pky_formeln" PRIMARY KEY ("int_formelid")
);

-- CreateTable
CREATE TABLE "tfx_gaue" (
    "int_gaueid" SERIAL NOT NULL,
    "int_verbaendeid" INTEGER NOT NULL,
    "var_name" VARCHAR(150),
    "var_kuerzel" VARCHAR(15),

    CONSTRAINT "pky_gaueid" PRIMARY KEY ("int_gaueid")
);

-- CreateTable
CREATE TABLE "tfx_gruppen" (
    "int_gruppenid" SERIAL NOT NULL,
    "int_vereineid" INTEGER NOT NULL,
    "var_name" VARCHAR(150),

    CONSTRAINT "pky_gruppenid" PRIMARY KEY ("int_gruppenid")
);

-- CreateTable
CREATE TABLE "tfx_gruppen_x_teilnehmer" (
    "int_gruppen_x_teilnehmerid" SERIAL NOT NULL,
    "int_gruppenid" INTEGER NOT NULL,
    "int_teilnehmerid" INTEGER NOT NULL,

    CONSTRAINT "pky_gruppen_x_teilnehmerid" PRIMARY KEY ("int_gruppen_x_teilnehmerid")
);

-- CreateTable
CREATE TABLE "tfx_jury_results" (
    "int_juryresultsid" SERIAL NOT NULL,
    "int_wertungenid" INTEGER,
    "int_disziplinen_felderid" INTEGER,
    "int_versuch" SMALLINT,
    "rel_leistung" REAL,
    "int_kp" SMALLINT DEFAULT 0,

    CONSTRAINT "pky_juryresultsid" PRIMARY KEY ("int_juryresultsid")
);

-- CreateTable
CREATE TABLE "tfx_konten" (
    "int_kontenid" SERIAL NOT NULL,
    "var_name" VARCHAR(150),
    "var_kontonummer" VARCHAR(10),
    "var_blz" VARCHAR(8),
    "var_bank" VARCHAR(150),
    "var_inhabe" VARCHAR(150),

    CONSTRAINT "pky_kontenid" PRIMARY KEY ("int_kontenid")
);

-- CreateTable
CREATE TABLE "tfx_laender" (
    "int_laenderid" SERIAL NOT NULL,
    "var_name" VARCHAR(150),
    "var_kuerzel" VARCHAR(4),

    CONSTRAINT "pky_laenderid" PRIMARY KEY ("int_laenderid")
);

-- CreateTable
CREATE TABLE "tfx_layout_felder" (
    "int_layout_felderid" SERIAL NOT NULL,
    "int_layoutid" INTEGER NOT NULL,
    "int_typ" SMALLINT,
    "var_font" VARCHAR(150),
    "rel_x" REAL,
    "rel_y" REAL,
    "rel_w" REAL,
    "rel_h" REAL,
    "var_value" VARCHAR(200),
    "int_align" SMALLINT DEFAULT 0,
    "int_layer" SMALLINT,

    CONSTRAINT "pky_layout_felderid" PRIMARY KEY ("int_layout_felderid")
);

-- CreateTable
CREATE TABLE "tfx_layouts" (
    "int_layoutid" SERIAL NOT NULL,
    "var_name" VARCHAR(100),
    "txt_comment" TEXT,

    CONSTRAINT "pky_layoutid" PRIMARY KEY ("int_layoutid")
);

-- CreateTable
CREATE TABLE "tfx_man_x_man_ab" (
    "int_man_x_man_abid" SERIAL NOT NULL,
    "int_mannschaftenid" INTEGER NOT NULL,
    "int_mannschaften_abzugid" INTEGER NOT NULL,

    CONSTRAINT "pky_man_x_man_abid" PRIMARY KEY ("int_man_x_man_abid")
);

-- CreateTable
CREATE TABLE "tfx_man_x_teilnehmer" (
    "int_man_x_teilnehmerid" SERIAL NOT NULL,
    "int_mannschaftenid" INTEGER NOT NULL,
    "int_teilnehmerid" INTEGER NOT NULL,
    "int_runde" SMALLINT,

    CONSTRAINT "pky_man_x_teilnehmerid" PRIMARY KEY ("int_man_x_teilnehmerid")
);

-- CreateTable
CREATE TABLE "tfx_mannschaften" (
    "int_mannschaftenid" SERIAL NOT NULL,
    "int_wettkaempfeid" INTEGER NOT NULL,
    "int_vereineid" INTEGER NOT NULL,
    "int_nummer" SMALLINT DEFAULT 1,
    "var_riege" VARCHAR(5) DEFAULT 1,
    "int_startnummer" INTEGER,

    CONSTRAINT "pky_mannschaftenid" PRIMARY KEY ("int_mannschaftenid")
);

-- CreateTable
CREATE TABLE "tfx_mannschaften_abzug" (
    "int_mannschaften_abzugid" SERIAL NOT NULL,
    "var_name" VARCHAR(100),
    "rel_abzug" REAL,

    CONSTRAINT "pky_mannschaften_abzugid" PRIMARY KEY ("int_mannschaften_abzugid")
);

-- CreateTable
CREATE TABLE "tfx_personen" (
    "int_personenid" SERIAL NOT NULL,
    "var_vorname" VARCHAR(150),
    "var_nachname" VARCHAR(150),
    "var_adresse" VARCHAR(200),
    "var_plz" VARCHAR(5),
    "var_ort" VARCHAR(150),
    "var_telefon" VARCHAR(25),
    "var_fax" VARCHAR(25),
    "var_email" VARCHAR(200),

    CONSTRAINT "pky_personenid" PRIMARY KEY ("int_personenid")
);

-- CreateTable
CREATE TABLE "tfx_quali_leistungen" (
    "int_quali_leistungenid" SERIAL NOT NULL,
    "int_wertungenid" INTEGER NOT NULL,
    "int_disziplinenid" INTEGER NOT NULL,
    "rel_leistung" REAL,

    CONSTRAINT "pky_quali_leistungenid" PRIMARY KEY ("int_quali_leistungenid")
);

-- CreateTable
CREATE TABLE "tfx_riegen_x_disziplinen" (
    "int_riegen_x_disziplinenid" SERIAL NOT NULL,
    "int_veranstaltungenid" INTEGER NOT NULL,
    "int_disziplinenid" INTEGER NOT NULL,
    "int_statusid" INTEGER NOT NULL,
    "var_riege" VARCHAR(5),
    "int_runde" SMALLINT,
    "bol_erstes_geraet" BOOLEAN DEFAULT false,

    CONSTRAINT "pky_riegen_x_disziplinenid" PRIMARY KEY ("int_riegen_x_disziplinenid")
);

-- CreateTable
CREATE TABLE "tfx_sport" (
    "int_sportid" SERIAL NOT NULL,
    "var_name" VARCHAR(100),

    CONSTRAINT "pky_sportid" PRIMARY KEY ("int_sportid")
);

-- CreateTable
CREATE TABLE "tfx_startreihenfolge" (
    "int_startreihenfolgeid" SERIAL NOT NULL,
    "int_wertungenid" INTEGER NOT NULL,
    "int_disziplinenid" INTEGER NOT NULL,
    "int_pos" SMALLINT,
    "int_kp" SMALLINT DEFAULT 0,

    CONSTRAINT "pky_startreihenfolge" PRIMARY KEY ("int_startreihenfolgeid")
);

-- CreateTable
CREATE TABLE "tfx_status" (
    "int_statusid" SERIAL NOT NULL,
    "var_name" VARCHAR(150),
    "ary_colorcode" VARCHAR(25) DEFAULT '{0,0,0}',
    "bol_bogen" BOOLEAN DEFAULT true,
    "bol_karte" BOOLEAN DEFAULT true,

    CONSTRAINT "pky_statusid" PRIMARY KEY ("int_statusid")
);

-- CreateTable
CREATE TABLE "tfx_teilnehmer" (
    "int_teilnehmerid" SERIAL NOT NULL,
    "int_vereineid" INTEGER NOT NULL,
    "var_vorname" VARCHAR(150),
    "var_nachname" VARCHAR(150),
    "int_geschlecht" SMALLINT NOT NULL,
    "dat_geburtstag" DATE,
    "bool_nur_jahr" BOOLEAN DEFAULT true,
    "int_startpassnummer" INTEGER DEFAULT 0,

    CONSTRAINT "pky_teilnehmerid" PRIMARY KEY ("int_teilnehmerid")
);

-- CreateTable
CREATE TABLE "tfx_veranstaltungen" (
    "int_veranstaltungenid" SERIAL NOT NULL,
    "int_wettkampforteid" INTEGER NOT NULL,
    "int_meldung_an" INTEGER,
    "int_ansprechpartner" INTEGER,
    "int_kontenid" INTEGER,
    "int_hauptwettkampf" INTEGER,
    "var_name" VARCHAR(250),
    "int_runde" SMALLINT DEFAULT 1,
    "dat_von" DATE NOT NULL,
    "dat_bis" DATE NOT NULL,
    "dat_meldeschluss" DATE,
    "bol_rundenwettkampf" BOOLEAN DEFAULT false,
    "var_veranstalter" VARCHAR(150),
    "int_edv" SMALLINT DEFAULT 0,
    "int_helfer" SMALLINT DEFAULT 0,
    "int_kampfrichter" SMALLINT DEFAULT 0,
    "var_meldung_website" VARCHAR(200),
    "var_verwendungszweck" VARCHAR(150),
    "rel_meldegeld" REAL DEFAULT 0,
    "rel_nachmeldung" REAL DEFAULT 0,
    "bol_faellig_nichtantritt" BOOLEAN DEFAULT false,
    "bol_ummeldung_moeglich" BOOLEAN DEFAULT false,
    "bol_nachmeldung_moeglich" BOOLEAN DEFAULT false,
    "txt_meldung_an" TEXT,
    "txt_startberechtigung" TEXT,
    "txt_teilnahmebedingungen" TEXT,
    "txt_siegerauszeichnung" TEXT,
    "txt_kampfrichter" TEXT,
    "txt_hinweise" TEXT,

    CONSTRAINT "pky_veranstaltungenid" PRIMARY KEY ("int_veranstaltungenid")
);

-- CreateTable
CREATE TABLE "tfx_verbaende" (
    "int_verbaendeid" SERIAL NOT NULL,
    "int_laenderid" INTEGER NOT NULL,
    "var_name" VARCHAR(150),
    "var_kuerzel" VARCHAR(8),

    CONSTRAINT "pky_verbaendeid" PRIMARY KEY ("int_verbaendeid")
);

-- CreateTable
CREATE TABLE "tfx_vereine" (
    "int_vereineid" SERIAL NOT NULL,
    "int_personenid" INTEGER,
    "var_name" VARCHAR(150),
    "int_start_ort" SMALLINT DEFAULT 0,
    "var_website" VARCHAR(200),
    "int_gaueid" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "pky_vereineid" PRIMARY KEY ("int_vereineid")
);

-- CreateTable
CREATE TABLE "tfx_wertungen" (
    "int_wertungenid" SERIAL NOT NULL,
    "int_wettkaempfeid" INTEGER NOT NULL,
    "int_teilnehmerid" INTEGER,
    "int_gruppenid" INTEGER,
    "int_mannschaftenid" INTEGER,
    "int_statusid" INTEGER NOT NULL,
    "int_runde" SMALLINT DEFAULT 1,
    "int_startnummer" INTEGER,
    "bol_ak" BOOLEAN DEFAULT false,
    "bol_startet_nicht" BOOLEAN DEFAULT false,
    "var_riege" VARCHAR(5),
    "var_comment" VARCHAR(150),

    CONSTRAINT "pky_wertungenid" PRIMARY KEY ("int_wertungenid")
);

-- CreateTable
CREATE TABLE "tfx_wertungen_details" (
    "int_wertungen_detailsid" SERIAL NOT NULL,
    "int_wertungenid" INTEGER NOT NULL,
    "int_disziplinenid" INTEGER NOT NULL,
    "int_versuch" SMALLINT,
    "rel_leistung" REAL,
    "int_kp" SMALLINT DEFAULT 0,

    CONSTRAINT "pky_wertungen_detailsid" PRIMARY KEY ("int_wertungen_detailsid")
);

-- CreateTable
CREATE TABLE "tfx_wertungen_x_disziplinen" (
    "int_wertungen_x_disziplinenid" SERIAL NOT NULL,
    "int_wertungenid" INTEGER NOT NULL,
    "int_disziplinenid" INTEGER NOT NULL,

    CONSTRAINT "pky_wertungen_x_disziplinenid" PRIMARY KEY ("int_wertungen_x_disziplinenid")
);

-- CreateTable
CREATE TABLE "tfx_wettkaempfe" (
    "int_wettkaempfeid" SERIAL NOT NULL,
    "int_veranstaltungenid" INTEGER NOT NULL,
    "int_bereicheid" INTEGER NOT NULL,
    "int_typ" SMALLINT DEFAULT 0,
    "var_nummer" VARCHAR(5),
    "var_name" VARCHAR(150),
    "yer_von" SMALLINT NOT NULL,
    "yer_bis" SMALLINT,
    "int_qualifikation" SMALLINT DEFAULT 0,
    "int_wertungen" SMALLINT,
    "bol_streichwertung" BOOLEAN DEFAULT false,
    "bol_ak_anzeigen" BOOLEAN DEFAULT false,
    "bol_wahlwettkampf" BOOLEAN DEFAULT false,
    "int_durchgang" SMALLINT DEFAULT 1,
    "int_bahn" SMALLINT DEFAULT 1,
    "tim_startzeit" TIME(6),
    "tim_einturnen" TIME(6),
    "bol_info_anzeigen" BOOLEAN DEFAULT false,
    "bol_kp" BOOLEAN DEFAULT false,
    "bol_sortasc" BOOLEAN DEFAULT false,
    "bol_mansort" BOOLEAN DEFAULT false,
    "bol_gerpkt" BOOLEAN DEFAULT false,
    "int_anz_streich" SMALLINT DEFAULT 0,

    CONSTRAINT "pky_wettkaempfeid" PRIMARY KEY ("int_wettkaempfeid")
);

-- CreateTable
CREATE TABLE "tfx_wettkaempfe_dispos" (
    "int_wettkaempfe_disposid" SERIAL NOT NULL,
    "int_wettkaempfe_x_disziplinenid" INTEGER NOT NULL,
    "int_sortx" SMALLINT DEFAULT 0,
    "int_sorty" SMALLINT DEFAULT 0,
    "int_kp" SMALLINT DEFAULT 0,

    CONSTRAINT "pky_wettkaempfe_disposid" PRIMARY KEY ("int_wettkaempfe_disposid")
);

-- CreateTable
CREATE TABLE "tfx_wettkaempfe_x_disziplinen" (
    "int_wettkaempfe_x_disziplinenid" SERIAL NOT NULL,
    "int_wettkaempfeid" INTEGER NOT NULL,
    "int_disziplinenid" INTEGER NOT NULL,
    "var_ausschreibung" VARCHAR(100),
    "int_sortierung" SMALLINT,
    "bol_kp" BOOLEAN DEFAULT false,
    "rel_max" REAL DEFAULT 0,

    CONSTRAINT "pky_wettkaempfe_x_disziplinenid" PRIMARY KEY ("int_wettkaempfe_x_disziplinenid")
);

-- CreateTable
CREATE TABLE "tfx_wettkampforte" (
    "int_wettkampforteid" SERIAL NOT NULL,
    "var_name" VARCHAR(150),
    "var_adresse" VARCHAR(200),
    "var_plz" VARCHAR(5),
    "var_ort" VARCHAR(150),

    CONSTRAINT "pky_wettkampforteid" PRIMARY KEY ("int_wettkampforteid")
);
