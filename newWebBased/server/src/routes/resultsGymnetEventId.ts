import { Router } from 'express';
import multer from 'multer';
import { authenticateToken, AuthRequest } from '../middleware/authBypass';
import { parseGymnetStandardExport } from '../utils/gymnetStandardExportParser';
import prisma from '../lib/prisma';
import {
  buildGymnetResultsServiceUrl,
  getGymnetDuplicateWarning,
  loadGymnetEventIdMapping,
  saveGymnetEventIdMapping,
} from '../utils/gymnetEventIdStore';

const router = Router();

function parseEventId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= 2147483647 ? parsed : null;
}

async function eventExists(eventId: number) {
  return Boolean(await prisma.tfx_veranstaltungen.findUnique({
    where: { int_veranstaltungenid: eventId },
    select: { int_veranstaltungenid: true },
  }));
}

const standardExportUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    const lowerName = file.originalname.toLowerCase();
    if (lowerName.endsWith('.xls') || lowerName.endsWith('.xlsx')) {
      callback(null, true);
    } else {
      callback(new Error('Only XLS/XLSX files are allowed'));
    }
  },
});

router.post('/gymnet-event-id/:eventId', authenticateToken, standardExportUpload.single('xlsFile'), async (req: AuthRequest, res) => {
  const eventId = parseEventId(req.params.eventId);
  if (eventId === null) return res.status(400).json({ error: 'Invalid eventId' });
  if (!req.file?.buffer) return res.status(400).json({ error: 'Standardexport-Datei ist erforderlich' });

  let parsed: ReturnType<typeof parseGymnetStandardExport>;
  try {
    parsed = parseGymnetStandardExport(req.file.buffer);
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : 'Import fehlgeschlagen' });
  }
  if (!parsed.evId || parsed.evId.length > 255) {
    return res.status(400).json({ error: 'Keine gültige evID in der Datei gefunden' });
  }
  try {
    if (!await eventExists(eventId)) return res.status(404).json({ error: 'Veranstaltung nicht gefunden' });
    const mapping = await saveGymnetEventIdMapping(eventId, {
      gymnetEventId: parsed.evId,
      evName: parsed.evName,
      evStart: parsed.evStart,
      evStop: parsed.evStop,
    });
    const duplicateWarning = await getGymnetDuplicateWarning(eventId, mapping.gymnetEventId);
    const warnings = [
      parsed.hasInconsistentEventId ? 'Die Datei enthält unterschiedliche evID-Werte. Es wurde die erste gefundene ID verwendet.' : null,
      duplicateWarning,
    ].filter(Boolean);
    return res.json({
      mapping,
      resultsServiceUrl: buildGymnetResultsServiceUrl(mapping.gymnetEventId),
      warning: warnings.join(' ') || null,
    });
  } catch (error) {
    console.error('Failed to store GymNet event ID:', error);
    return res.status(500).json({ error: 'GymNet-Event-ID konnte nicht gespeichert werden' });
  }
});

router.get('/gymnet-event-id/:eventId', authenticateToken, async (req: AuthRequest, res) => {
  const eventId = parseEventId(req.params.eventId);
  if (eventId === null) return res.status(400).json({ error: 'Invalid eventId' });
  try {
    const mapping = await loadGymnetEventIdMapping(eventId);
    if (!mapping) return res.status(404).json({ error: 'Keine GymNet Event-ID hinterlegt' });
    const warning = await getGymnetDuplicateWarning(eventId, mapping.gymnetEventId);
    return res.json({ mapping, resultsServiceUrl: buildGymnetResultsServiceUrl(mapping.gymnetEventId), warning });
  } catch (error) {
    console.error('Failed to load GymNet event ID:', error);
    return res.status(500).json({ error: 'GymNet-Event-ID konnte nicht geladen werden' });
  }
});

router.put('/gymnet-event-id/:eventId', authenticateToken, async (req: AuthRequest, res) => {
  const eventId = parseEventId(req.params.eventId);
  if (eventId === null) return res.status(400).json({ error: 'Invalid eventId' });

  const { gymnetEventId, evName, evStart, evStop } = req.body ?? {};
  if (typeof gymnetEventId !== 'string' || !gymnetEventId.trim() || gymnetEventId.trim().length > 255) {
    return res.status(400).json({ error: 'gymnetEventId ist erforderlich' });
  }

  try {
    if (!await eventExists(eventId)) return res.status(404).json({ error: 'Veranstaltung nicht gefunden' });
    const mapping = await saveGymnetEventIdMapping(eventId, {
      gymnetEventId: gymnetEventId.trim(),
      evName: typeof evName === 'string' ? evName : '',
      evStart: typeof evStart === 'string' ? evStart : '',
      evStop: typeof evStop === 'string' ? evStop : '',
    });
    const warning = await getGymnetDuplicateWarning(eventId, mapping.gymnetEventId);
    return res.json({ mapping, resultsServiceUrl: buildGymnetResultsServiceUrl(mapping.gymnetEventId), warning });
  } catch (error) {
    console.error('Failed to store GymNet event ID:', error);
    return res.status(500).json({ error: 'GymNet-Event-ID konnte nicht gespeichert werden' });
  }
});

export default router;
