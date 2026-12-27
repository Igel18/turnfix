import * as XLSX from 'xlsx';

export interface GymnetStaffRow {
  row: number;
  personId: string;
  firstName: string;
  lastName: string;
  birthDate: Date | null;
  gender: string;
  country: string;
  clubId: string;
  clubDtbId: string;
  clubName: string;
  taskId: string;
  taskNumber: string;
  task: string;
  category: string;
  bookingId: string;
  licences: string;
  address: string;
  postalCode: string;
  city: string;
  phone: string;
  email: string;
}

function parseDate(value: unknown, row: number): Date | null {
  if (value === '' || value == null) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }
  const text = String(value).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const german = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text);
  const year = Number(iso?.[1] ?? german?.[3]);
  const month = Number(iso?.[2] ?? german?.[2]);
  const day = Number(iso?.[3] ?? german?.[1]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (!year || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error(`Zeile ${row}: ungültiges Geburtsdatum.`);
  }
  return date;
}

export function parseGymnetStaff(buffer: Buffer): GymnetStaffRow[] {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  if (!workbook.SheetNames.length) throw new Error('Die Datei enthält kein Tabellenblatt.');
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const formatted = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: false });
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: true });
  if (!formatted.length) throw new Error('Die Datei enthält keine Datenzeilen.');
  const columns = new Map(Object.keys(formatted[0]).map(key => [key.trim().toLowerCase(), key]));
  const required = ['perid', 'pername', 'pervorname', 'verid', 'verdtbkennung', 'verkurzname', 'waid', 'wabezeichnung'];
  const missing = required.filter(key => !columns.has(key));
  if (missing.length) throw new Error(`Erforderliche Spalten fehlen: ${missing.join(', ')}.`);
  const value = (row: Record<string, unknown>, key: string): string =>
    String(row[columns.get(key.toLowerCase()) ?? ''] ?? '').trim();
  return formatted.map((entry, index) => {
    const row = index + 2;
    const personId = value(entry, 'perID');
    const firstName = value(entry, 'perVorname');
    const lastName = value(entry, 'perName');
    const clubId = value(entry, 'verID');
    const clubDtbId = value(entry, 'verDTBKennung');
    const clubName = value(entry, 'verKurzname');
    const taskId = value(entry, 'waID');
    const task = value(entry, 'waBezeichnung');
    if (!personId || !firstName || !lastName || (!clubId && !clubDtbId) || !taskId || !task) {
      throw new Error(`Zeile ${row}: Personen-ID, Name, Vereinskennung und Aufgabe müssen vorhanden sein.`);
    }
    const result = {
      row, personId, firstName, lastName, clubId, clubDtbId, clubName, taskId, task,
      birthDate: parseDate(raw[index][columns.get('pergeburt') ?? ''], row),
      gender: value(entry, 'perGeschlecht'),
      country: value(entry, 'perLand'),
      taskNumber: value(entry, 'waNr'),
      category: value(entry, 'Kategorie'),
      bookingId: value(entry, 'BuchungsID'),
      licences: value(entry, 'Lizenzen'),
      address: [value(entry, 'perStrasse'), value(entry, 'perHaus')].filter(Boolean).join(' '),
      postalCode: value(entry, 'perPLZ'),
      city: value(entry, 'perOrt'),
      phone: value(entry, 'perTelefon'),
      email: value(entry, 'perEmail'),
    };
    const limits: Array<[string, number]> = [
      [personId, 255], [firstName, 150], [lastName, 150], [clubId, 255], [clubDtbId, 255],
      [taskId, 255], [task, 255], [result.taskNumber, 255], [result.category, 255],
      [result.bookingId, 255], [result.address, 200], [result.postalCode, 5],
      [result.city, 150], [result.phone, 25], [result.email, 200],
      [result.gender, 64], [result.country, 150],
    ];
    if (limits.some(([text, limit]) => text.length > limit)) {
      throw new Error(`Zeile ${row}: Ein Feld überschreitet die zulässige Länge.`);
    }
    return result;
  });
}
