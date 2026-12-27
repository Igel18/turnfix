import 'dotenv/config';
import { createHash } from 'crypto';
import prisma, { getCurrentDatabaseName } from '../lib/prisma';
import { loadMappingProfile, type GymnetMappingProfile } from '../utils/gymnetMapping';

export async function importLegacyGymnetDisciplineMappings(args: string[]) {
  const valueAfter = (option: string) => {
    const index = args.indexOf(option);
    return index >= 0 ? args[index + 1] : undefined;
  };
  const profile = valueAfter('--profile');
  if (profile !== 'preset' && profile !== 'existing') {
    throw new Error('Verwendung: --profile <preset|existing> [--apply --confirm-target <Ziel> --confirm-profile <Profil> --confirm-preview <Prüfwert>]');
  }
  const database = await getCurrentDatabaseName();
  if (!database || !process.env.DATABASE_URL) throw new Error('Datenbankverbindung konnte nicht geprüft werden');
  const url = new URL(process.env.DATABASE_URL);
  const target = `${url.hostname}:${url.port || '5432'}/${database}?schema=${url.searchParams.get('schema') || 'public'}`;
  const source = loadMappingProfile(profile as GymnetMappingProfile);
  const disciplines = await prisma.tfx_disziplinen.findMany({
    select: { int_disziplinenid: true, var_name: true },
  });
  const existing = await prisma.tfx_disziplinen_import_ids.findMany({ where: { var_quelle: 'gymnet' } });
  const byId = new Map(disciplines.map(row => [row.int_disziplinenid, row]));
  const current = new Map(existing.map(row => [`${row.var_typ}:${row.var_import_id}`, row.int_disziplinenid]));
  const entries = ([
    ...Object.entries(source.byWedDisId).map(([code, entry]) => ({ type: 'wedDisID', code, entry })),
    ...Object.entries(source.byWedDisNr).map(([code, entry]) => ({ type: 'wedDisNr', code, entry })),
  ]).map(({ type, code, entry }) => {
    const discipline = byId.get(entry.id);
    const assigned = current.get(`${type}:${code}`);
    const status = !discipline ? 'missing' : discipline.var_name !== entry.name ? 'name-mismatch'
      : assigned === entry.id ? 'already-present' : assigned !== undefined ? 'conflict' : 'ready';
    return { type, code, disciplineId: entry.id, expectedName: entry.name, actualName: discipline?.var_name, assigned, status };
  });

  const preview = createHash('sha256').update(JSON.stringify({ target, profile, entries })).digest('hex');
  console.log(JSON.stringify({ target, profile, preview, entries }, null, 2));
  if (!args.includes('--apply')) {
    console.log(`Vorschau: Keine Änderungen. Nach Prüfung --apply --confirm-target "${target}" --confirm-profile ${profile} --confirm-preview ${preview} ergänzen.`);
    return;
  }
  if (valueAfter('--confirm-target') !== target || valueAfter('--confirm-profile') !== profile ||
      valueAfter('--confirm-preview') !== preview) {
    throw new Error('Datenbankziel, Profil und unveränderte Vorschau müssen ausdrücklich bestätigt werden.');
  }
  const ready = entries.filter(entry => entry.status === 'ready');
  await prisma.$transaction(async tx => {
    for (const entry of ready) {
      const discipline = await tx.tfx_disziplinen.findUnique({ where: { int_disziplinenid: entry.disciplineId } });
      if (!discipline || discipline.var_name !== entry.expectedName) throw new Error(`Disziplin ${entry.disciplineId} hat sich seit der Prüfung geändert.`);
      await tx.tfx_disziplinen_import_ids.create({
        data: { int_disziplinenid: entry.disciplineId, var_quelle: 'gymnet', var_typ: entry.type, var_import_id: entry.code },
      });
    }
  });
  console.log(`${ready.length} Zuordnungen übernommen; abweichende oder vorhandene Einträge bleiben unverändert.`);
}

if (require.main === module) {
  importLegacyGymnetDisciplineMappings(process.argv.slice(2))
    .catch(error => {
      console.error('Übernahme fehlgeschlagen:', error instanceof Error ? error.message : error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
