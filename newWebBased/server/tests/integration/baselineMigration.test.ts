import { randomUUID } from 'crypto';
import { readFileSync } from 'fs';
import path from 'path';
import { Client } from 'pg';

describe('Baseline migrations', () => {
  it('preserves existing events and allows venues to be omitted', async () => {
    const databaseUrl = process.env.TEST_DATABASE_URL;
    if (!databaseUrl || !new URL(databaseUrl).pathname.startsWith('/turnfix_test_')) {
      throw new Error('Migration test requires an isolated test database');
    }

    const schema = `migration_test_${randomUUID().replace(/-/g, '')}`;
    const migrationRoot = path.resolve(__dirname, '../../prisma/migrations');
    const baseline = readFileSync(path.join(migrationRoot, '0_init/migration.sql'), 'utf8');
    const optionalVenue = readFileSync(
      path.join(migrationRoot, '20261226140000_optional_event_venue/migration.sql'),
      'utf8'
    );
    const client = new Client({ connectionString: databaseUrl });
    await client.connect();

    try {
      await client.query('BEGIN');
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`SET LOCAL search_path TO "${schema}"`);
      await client.query(baseline);

      const venue = await client.query(
        'INSERT INTO "tfx_wettkampforte" ("var_name") VALUES ($1) RETURNING "int_wettkampforteid"',
        ['Test venue']
      );
      await client.query(
        'INSERT INTO "tfx_veranstaltungen" ("int_wettkampforteid", "var_name", "dat_von", "dat_bis") VALUES ($1, $2, $3, $3)',
        [venue.rows[0].int_wettkampforteid, 'Existing event', '2026-01-01']
      );
      await client.query('SAVEPOINT before_missing_venue');
      await expect(
        client.query(
          'INSERT INTO "tfx_veranstaltungen" ("dat_von", "dat_bis") VALUES ($1, $1)',
          ['2026-01-01']
        )
      ).rejects.toMatchObject({ code: '23502' });
      await client.query('ROLLBACK TO SAVEPOINT before_missing_venue');

      await client.query(optionalVenue);
      await client.query(
        'INSERT INTO "tfx_veranstaltungen" ("var_name", "dat_von", "dat_bis") VALUES ($1, $2, $2)',
        ['Event without venue', '2026-01-01']
      );
      await client.query(optionalVenue);

      const events = await client.query(
        'SELECT "var_name", "int_wettkampforteid" FROM "tfx_veranstaltungen" ORDER BY "var_name"'
      );
      expect(events.rows).toEqual([
        { var_name: 'Event without venue', int_wettkampforteid: null },
        { var_name: 'Existing event', int_wettkampforteid: venue.rows[0].int_wettkampforteid },
      ]);
    } finally {
      await client.query('ROLLBACK');
      await client.end();
    }
  });
});
