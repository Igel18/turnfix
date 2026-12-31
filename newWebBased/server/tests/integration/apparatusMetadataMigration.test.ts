import { randomUUID } from 'crypto';
import { readFileSync } from 'fs';
import path from 'path';
import { Client } from 'pg';

describe('Apparatus metadata migration', () => {
  it('preserves legacy links and isolates metadata by evaluation and discipline', async () => {
    const databaseUrl = process.env.TEST_DATABASE_URL;
    if (!databaseUrl || !new URL(databaseUrl).pathname.startsWith('/turnfix_test_')) {
      throw new Error('Migration test requires an isolated test database');
    }

    const schema = `apparatus_${randomUUID().replace(/-/g, '')}`;
    const client = new Client({ connectionString: databaseUrl });
    const root = path.resolve(__dirname, '../../prisma/migrations');
    const migration = (name: string) => readFileSync(path.join(root, name, 'migration.sql'), 'utf8');
    await client.connect();
    try {
      await client.query('BEGIN');
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`SET LOCAL search_path TO "${schema}"`);
      await client.query(migration('0_init'));
      await client.query('INSERT INTO "tfx_wettkaempfe" ("int_wettkaempfeid", "int_veranstaltungenid", "int_bereicheid", "yer_von") VALUES (1, 1, 1, 2000)');
      await client.query('INSERT INTO "tfx_status" ("int_statusid", "var_name") VALUES (1, $1), (2, $2)', ['Teilnehmer', 'Geraet']);
      await client.query('INSERT INTO "tfx_wertungen" ("int_wertungenid", "int_wettkaempfeid", "int_statusid") VALUES (1, 1, 1)');
      await client.query('INSERT INTO "tfx_disziplinen" ("int_disziplinenid", "int_sportid") VALUES (1, 1), (2, 1)');
      await client.query('INSERT INTO "tfx_wertungen_x_disziplinen" ("int_wertungenid", "int_disziplinenid") VALUES (1, 1), (1, 1)');
      await client.query('INSERT INTO "tfx_wertungen_details" ("int_wertungenid", "int_disziplinenid", "int_versuch", "rel_leistung") VALUES (1, 1, 1, 0), (1, 1, 2, 9.5)');

      await client.query(migration('20261228110000_wertungen_geraete'));

      const oldLinks = await client.query('SELECT COUNT(*)::int AS count FROM "tfx_wertungen_x_disziplinen"');
      expect(oldLinks.rows[0].count).toBe(2);
      const scores = await client.query('SELECT "rel_leistung" FROM "tfx_wertungen_details" ORDER BY "int_versuch"');
      expect(scores.rows.map(row => row.rel_leistung)).toEqual([0, 9.5]);
      const competition = await client.query('SELECT "bol_uebungsstufe" FROM "tfx_wettkaempfe" WHERE "int_wettkaempfeid" = 1');
      expect(competition.rows[0].bol_uebungsstufe).toBe(false);

      const created = await client.query(
        'INSERT INTO "tfx_wertungen_geraete" ("int_wertungenid", "int_disziplinenid", "int_statusid", "var_uebungsstufe", "txt_uebungsaufzeichnung") VALUES (1, 1, 2, $1, $2) RETURNING "int_wertungen_geraeteid", "int_version"',
        ['P4', 'Notiz'],
      );
      expect(created.rows[0].int_version).toBe(1);
      await client.query('INSERT INTO "tfx_wertungen_geraete" ("int_wertungenid", "int_disziplinenid") VALUES (1, 2)');
      await client.query('SAVEPOINT before_duplicate');
      await expect(client.query('INSERT INTO "tfx_wertungen_geraete" ("int_wertungenid", "int_disziplinenid") VALUES (1, 1)')).rejects.toMatchObject({ code: '23505' });
      await client.query('ROLLBACK TO SAVEPOINT before_duplicate');
      await client.query('SAVEPOINT before_invalid_status');
      await expect(client.query('UPDATE "tfx_wertungen_geraete" SET "int_statusid" = 999 WHERE "int_disziplinenid" = 1')).rejects.toMatchObject({ code: '23503' });
      await client.query('ROLLBACK TO SAVEPOINT before_invalid_status');

      const storageName = randomUUID();
      await client.query(
        'INSERT INTO "tfx_wertungen_anlagen" ("int_wertungen_geraeteid", "var_dateiname", "var_speichername", "int_groesse") VALUES ($1, $2, $3, 10)',
        [created.rows[0].int_wertungen_geraeteid, 'uebung.txt', storageName],
      );
      const participantStatus = await client.query('SELECT "int_statusid" FROM "tfx_wertungen" WHERE "int_wertungenid" = 1');
      expect(participantStatus.rows[0].int_statusid).toBe(1);
      await client.query('DELETE FROM "tfx_wertungen" WHERE "int_wertungenid" = 1');
      expect((await client.query('SELECT COUNT(*)::int AS count FROM "tfx_wertungen_geraete"')).rows[0].count).toBe(0);
      expect((await client.query('SELECT COUNT(*)::int AS count FROM "tfx_wertungen_anlagen"')).rows[0].count).toBe(0);
      const pendingDeletes = await client.query('SELECT "var_speichername" FROM "tfx_wertungen_anlagen_loeschungen"');
      expect(pendingDeletes.rows).toEqual([{ var_speichername: storageName }]);
    } finally {
      await client.query('ROLLBACK');
      await client.end();
    }
  });
});
