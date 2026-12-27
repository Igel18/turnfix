import { randomUUID } from 'crypto';
import { readFileSync } from 'fs';
import path from 'path';
import { Client } from 'pg';

it('preserves existing persons and club contacts when adding memberships and identifiers', async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  const schema = `person_club_test_${randomUUID().replace(/-/g, '')}`;
  const root = path.resolve(__dirname, '../../prisma/migrations');
  const migration = (name: string) => readFileSync(path.join(root, name, 'migration.sql'), 'utf8');
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET LOCAL search_path TO "${schema}"`);
    for (const name of [
      '0_init',
      '20261226140000_optional_event_venue',
      '20261226160000_event_squads',
      '20261227090000_event_import_ids',
      '20261227110000_discipline_import_ids',
      '20261227120000_label_templates',
    ]) await client.query(migration(name));
    const person = await client.query(
      'INSERT INTO "tfx_personen" ("var_vorname", "var_nachname") VALUES ($1, $2) RETURNING "int_personenid"',
      ['Existing', 'Contact']
    );
    const id = person.rows[0].int_personenid;
    await client.query(
      'INSERT INTO "tfx_vereine" ("var_name", "int_gaueid", "int_personenid") VALUES ($1, $2, $3)',
      ['Existing club', 1, id]
    );

    await client.query(migration('20261227130000_person_club_import_ids'));
    const result = await client.query(
      'SELECT p."var_vorname", p."int_vereineid", v."int_personenid" FROM "tfx_personen" p JOIN "tfx_vereine" v ON v."int_personenid" = p."int_personenid"'
    );
    expect(result.rows).toEqual([{ var_vorname: 'Existing', int_vereineid: null, int_personenid: id }]);
    await client.query(migration('20261227150000_event_staff'));
    const afterStaffMigration = await client.query(
      'SELECT p."var_vorname", p."var_gymnet_id", p."dat_geburtstag", v."int_personenid" FROM "tfx_personen" p JOIN "tfx_vereine" v ON v."int_personenid" = p."int_personenid"'
    );
    expect(afterStaffMigration.rows).toEqual([{
      var_vorname: 'Existing', var_gymnet_id: null, dat_geburtstag: null, int_personenid: id,
    }]);
    const event = await client.query(
      'INSERT INTO "tfx_veranstaltungen" ("var_name", "dat_von", "dat_bis") VALUES ($1, $2, $3) RETURNING "int_veranstaltungenid"',
      ['Existing event', '2026-01-01', '2026-01-01']
    );
    const staff = await client.query(
      'INSERT INTO "tfx_veranstaltungen_mitarbeiter" ("int_veranstaltungenid", "int_personenid") VALUES ($1, $2) RETURNING "int_veranstaltungen_mitarbeiterid"',
      [event.rows[0].int_veranstaltungenid, id]
    );
    await client.query(migration('20261227160000_judge_assignments'));
    const afterJudgeMigration = await client.query(
      'SELECT p."var_vorname", m."int_veranstaltungen_mitarbeiterid" FROM "tfx_personen" p JOIN "tfx_veranstaltungen_mitarbeiter" m ON m."int_personenid" = p."int_personenid"'
    );
    expect(afterJudgeMigration.rows).toEqual([{
      var_vorname: 'Existing', int_veranstaltungen_mitarbeiterid: staff.rows[0].int_veranstaltungen_mitarbeiterid,
    }]);
    await client.query(
      'INSERT INTO "tfx_teilnehmer" ("int_vereineid", "var_vorname", "var_nachname", "int_geschlecht") VALUES ($1, $2, $3, $4)',
      [1, 'Existing', 'Athlete', 2]
    );
    await client.query(migration('20261227170000_participant_gymnet_id'));
    const athlete = await client.query('SELECT "var_vorname", "var_nachname", "var_gymnet_id" FROM "tfx_teilnehmer"');
    expect(athlete.rows).toEqual([{ var_vorname: 'Existing', var_nachname: 'Athlete', var_gymnet_id: null }]);
    await client.query(
      'INSERT INTO "tfx_etiketten_vorlagen" ("var_name", "js_einstellungen") VALUES ($1, $2)',
      ['Existing profile', JSON.stringify({ width: 48.5, height: 16.9 })]
    );
    await client.query(migration('20261227210000_label_designs'));
    const profiles = await client.query('SELECT "var_name", "js_einstellungen" FROM "tfx_etiketten_vorlagen"');
    expect(profiles.rows).toEqual([{ var_name: 'Existing profile', js_einstellungen: { width: 48.5, height: 16.9 } }]);
    const designs = await client.query('SELECT "var_name", "js_layout" FROM "tfx_etiketten_designs"');
    expect(designs.rows).toEqual([expect.objectContaining({ var_name: 'Standard', js_layout: expect.objectContaining({ mode: 'flow' }) })]);
  } finally {
    await client.query('ROLLBACK');
    await client.end();
  }
});
