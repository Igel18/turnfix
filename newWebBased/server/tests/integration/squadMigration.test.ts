import { randomUUID } from 'crypto';
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import path from 'path';
import { Client } from 'pg';
import { PrismaClient } from '@prisma/client';

describe('Squad migration', () => {
  it('deploys migrations to a baselined legacy schema and preserves existing squads', async () => {
    const databaseUrl = process.env.TEST_DATABASE_URL;
    if (!databaseUrl || !new URL(databaseUrl).pathname.startsWith('/turnfix_test_')) {
      throw new Error('Migration test requires an isolated test database');
    }
    const serverRoot = path.resolve(__dirname, '../..');
    const schema = `squad_upgrade_${randomUUID().replace(/-/g, '')}`;
    const client = new Client({ connectionString: databaseUrl });
    const target = new URL(databaseUrl);
    target.searchParams.set('schema', schema);
    const migrationClient = new PrismaClient({ datasources: { db: { url: target.toString() } } });
    const { checkHistory } = require('../../../../setup/installer/scripts/check-upgrade-migrations');
    const prismaCli = path.join(serverRoot, 'node_modules', 'prisma', 'build', 'index.js');
    const runPrisma = (...args: string[]) => execFileSync(process.execPath, [prismaCli, ...args], {
      cwd: serverRoot,
      env: { ...process.env, DATABASE_URL: target.toString() },
      encoding: 'utf8',
    });

    await client.connect();
    try {
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`SET search_path TO "${schema}"`);
      await client.query(readFileSync(path.join(serverRoot, 'prisma', 'migrations', '0_init', 'migration.sql'), 'utf8'));
      await client.query('INSERT INTO "tfx_veranstaltungen" ("int_veranstaltungenid", "int_wettkampforteid", "dat_von", "dat_bis") VALUES (1, 1, $1, $1)', ['2026-01-01']);
      await client.query('INSERT INTO "tfx_wettkaempfe" ("int_wettkaempfeid", "int_veranstaltungenid", "int_bereicheid", "yer_von") VALUES (1, 1, 1, 1)');
      await client.query('INSERT INTO "tfx_wertungen" ("int_wettkaempfeid", "int_statusid", "var_riege") VALUES (1, 1, $1)', ['Alt']);

      await expect(checkHistory(migrationClient)).rejects.toThrow('no Prisma migration history');
      runPrisma('migrate', 'resolve', '--applied', '0_init');
      await expect(checkHistory(migrationClient)).resolves.toBeUndefined();
      runPrisma('migrate', 'deploy');
      const diff = runPrisma('migrate', 'diff', '--from-schema-datasource', 'prisma/schema.prisma',
        '--to-schema-datamodel', 'prisma/schema.prisma', '--script');
      // relationMode=prisma cannot represent these intentionally enforced database foreign keys.
      const expectedForeignKeys = [
        ['tfx_disziplinen_import_ids', 'tfx_disziplinen_import_ids_discipline_fkey'],
        ['tfx_kampfrichter_einteilungen', 'tfx_judge_assignment_discipline_fkey'],
        ['tfx_kampfrichter_einteilungen', 'tfx_judge_assignment_staff_fkey'],
        ['tfx_personen', 'tfx_personen_int_vereineid_fkey'],
        ['tfx_veranstaltungen_import_ids', 'tfx_veranstaltungen_import_ids_event_fkey'],
        ['tfx_veranstaltungen_mitarbeiter', 'tfx_event_staff_event_fkey'],
        ['tfx_veranstaltungen_mitarbeiter', 'tfx_event_staff_person_fkey'],
        ['tfx_veranstaltungen_mitarbeiter_aufgaben', 'tfx_staff_task_staff_fkey'],
        ['tfx_veranstaltungen_mitarbeiter_aufgaben', 'tfx_staff_task_type_fkey'],
        ['tfx_veranstaltungen_mitarbeiter_manuelle_aufgaben', 'tfx_staff_manual_task_staff_fkey'],
        ['tfx_veranstaltungen_mitarbeiter_manuelle_aufgaben', 'tfx_staff_manual_task_type_fkey'],
        ['tfx_vereine_import_ids', 'tfx_vereine_import_ids_club_fkey'],
        ['tfx_uebungen', 'tfx_ueb_disziplin_fkey'],
        ['tfx_uebungen', 'tfx_ueb_programm_fkey'],
        ['tfx_uebungen_bilder', 'tfx_ueb_bild_uebung_fkey'],
        ['tfx_uebungen_material_anlagen', 'tfx_uma_uebung_fkey'],
        ['tfx_wertungen_anlagen', 'tfx_wa_geraet_fkey'],
        ['tfx_wertungen_geraete', 'tfx_wg_disziplin_fkey'],
        ['tfx_wertungen_geraete', 'tfx_wg_status_fkey'],
        ['tfx_wertungen_geraete', 'tfx_wg_uebung_fkey'],
        ['tfx_wertungen_geraete', 'tfx_wg_wertung_fkey'],
        ['tfx_wettkampf_uebungsprogramme', 'tfx_wup_disziplin_fkey'],
        ['tfx_wettkampf_uebungsprogramme', 'tfx_wup_programm_fkey'],
        ['tfx_wettkampf_uebungsprogramme', 'tfx_wup_wettkampf_fkey'],
      ].map(([table, constraint]) => `ALTER TABLE "${table}" DROP CONSTRAINT "${constraint}";`).sort();
      const statements = diff.split(/\r?\n/).map(line => line.trim())
        .filter(line => line && !line.startsWith('--')).sort();
      expect(statements).toEqual(expectedForeignKeys);
      const squads = await client.query('SELECT "var_name" FROM "tfx_riegen" WHERE "int_veranstaltungenid" = 1');
      expect(squads.rows).toEqual([{ var_name: 'Alt' }]);
      await client.query('UPDATE "tfx_wertungen" SET "var_riege" = $1 WHERE "int_wettkaempfeid" = 1', ['Langer Riegenname']);
      const migrated = await client.query('SELECT "var_name" FROM "tfx_riegen" WHERE "var_name" = $1', ['Langer Riegenname']);
      expect(migrated.rows).toEqual([{ var_name: 'Langer Riegenname' }]);
    } finally {
      await migrationClient.$disconnect();
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await client.end();
    }
  });

  it('backfills squads from scores, teams and device assignments per event', async () => {
    const databaseUrl = process.env.TEST_DATABASE_URL;
    if (!databaseUrl || !new URL(databaseUrl).pathname.startsWith('/turnfix_test_')) {
      throw new Error('Migration test requires an isolated test database');
    }
    const root = path.resolve(__dirname, '../../prisma/migrations');
    const readMigration = (name: string) => readFileSync(path.join(root, name, 'migration.sql'), 'utf8');
    const schema = `squad_test_${randomUUID().replace(/-/g, '')}`;
    const client = new Client({ connectionString: databaseUrl });
    await client.connect();
    try {
      await client.query('BEGIN');
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`SET LOCAL search_path TO "${schema}"`);
      await client.query(readMigration('0_init'));
      await client.query(readMigration('20261226140000_optional_event_venue'));
      await client.query('INSERT INTO "tfx_veranstaltungen" ("int_veranstaltungenid", "dat_von", "dat_bis") VALUES (1, $1, $1), (2, $1, $1)', ['2026-01-01']);
      await client.query('INSERT INTO "tfx_wettkaempfe" ("int_wettkaempfeid", "int_veranstaltungenid", "int_bereicheid", "yer_von") VALUES (1, 1, 1, 1), (2, 2, 1, 1)');
      await client.query('INSERT INTO "tfx_wertungen" ("int_wettkaempfeid", "int_statusid", "var_riege") VALUES (1, 1, $1), (2, 1, $1), (1, 1, $2)', ['rot', '']);
      await client.query('INSERT INTO "tfx_mannschaften" ("int_wettkaempfeid", "int_vereineid", "var_riege") VALUES (1, 1, $1), (1, 1, $2)', ['rot', 'blau']);
      await client.query('INSERT INTO "tfx_riegen_x_disziplinen" ("int_veranstaltungenid", "int_disziplinenid", "int_statusid", "var_riege") VALUES (1, 1, 1, $1)', ['gelb']);
      await client.query(readMigration('20261226160000_event_squads'));

      const squads = await client.query('SELECT "int_veranstaltungenid", "var_name" FROM "tfx_riegen" ORDER BY 1, 2');
      expect(squads.rows).toEqual([
        { int_veranstaltungenid: 1, var_name: 'blau' },
        { int_veranstaltungenid: 1, var_name: 'gelb' },
        { int_veranstaltungenid: 1, var_name: 'rot' },
        { int_veranstaltungenid: 2, var_name: 'rot' },
      ]);

      await client.query('UPDATE "tfx_riegen" SET "var_hintergrundfarbe" = $1 WHERE "int_veranstaltungenid" = 1 AND "var_name" = $2', ['#ff0000', 'rot']);
      await client.query('INSERT INTO "tfx_wertungen" ("int_wettkaempfeid", "int_statusid", "var_riege") VALUES (1, 1, $1), (1, 1, $2)', ['score-neu', 'rot']);
      await client.query('INSERT INTO "tfx_mannschaften" ("int_wettkaempfeid", "int_vereineid", "var_riege") VALUES (1, 1, $1)', ['team-neu']);
      await client.query('INSERT INTO "tfx_riegen_x_disziplinen" ("int_veranstaltungenid", "int_disziplinenid", "int_statusid", "var_riege") VALUES (1, 1, 1, $1)', ['geraet-neu']);
      await client.query('DELETE FROM "tfx_wertungen" WHERE "var_riege" = $1', ['score-neu']);
      await client.query('DELETE FROM "tfx_mannschaften" WHERE "var_riege" = $1', ['team-neu']);
      await client.query('DELETE FROM "tfx_riegen_x_disziplinen" WHERE "var_riege" = $1', ['geraet-neu']);
      const persisted = await client.query(
        'SELECT "var_name", "var_hintergrundfarbe" FROM "tfx_riegen" WHERE "int_veranstaltungenid" = 1 AND "var_name" = ANY($1) ORDER BY "var_name"',
        [['score-neu', 'team-neu', 'geraet-neu', 'rot']]
      );
      expect(persisted.rows).toEqual([
        { var_name: 'geraet-neu', var_hintergrundfarbe: null },
        { var_name: 'rot', var_hintergrundfarbe: '#ff0000' },
        { var_name: 'score-neu', var_hintergrundfarbe: null },
        { var_name: 'team-neu', var_hintergrundfarbe: null },
      ]);

      await client.query('UPDATE "tfx_wettkaempfe" SET "int_veranstaltungenid" = 2 WHERE "int_wettkaempfeid" = 1');
      const moved = await client.query('SELECT "var_name" FROM "tfx_riegen" WHERE "int_veranstaltungenid" = 2 ORDER BY "var_name"');
      expect(moved.rows).toEqual([{ var_name: 'blau' }, { var_name: 'rot' }]);
    } finally {
      await client.query('ROLLBACK');
      await client.end();
    }
  });
});
