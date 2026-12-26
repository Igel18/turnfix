import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { authenticateToken, AuthRequest } from '../middleware/authBypass';
import prisma from '../lib/prisma';
import { findStatusByName } from '../utils/squadStatusUtils';
import { lockTeam } from '../utils/teamLock';
import { synchronizeTeamSquadScores } from '../utils/teamSquadAssignment';

const router = Router();

// Validation schemas
const squadProperties = {
  number: z.number().int().min(0).nullable().optional(),
  areaId: z.number().int().positive().nullable().optional(),
  backgroundColor: z.string().regex(/^#[0-9a-f]{6}$/i).nullable().optional(),
  textColor: z.string().regex(/^#[0-9a-f]{6}$/i).nullable().optional(),
};

const createSquadSchema = z.object({
  eventId: z.number().int().positive(),
  name: z.string().trim().min(1).max(100),
  ...squadProperties,
});

const assignParticipantToSquadSchema = z.object({
  participantId: z.number().int().positive(),
  squadName: z.string().min(1).max(100),
  eventId: z.number().int().positive(),
});

const updateSquadSchema = z.object({
  eventId: z.number().int().positive(),
  oldSquadName: z.string().min(1),
  newSquadName: z.string().trim().min(1).max(100),
  ...squadProperties,
});

const assignTeamSchema = z.object({
  eventId: z.number().int().positive(),
  teamId: z.number().int().positive(),
  squadName: z.string().trim().min(1).max(100).nullable()
});

router.put('/team', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { eventId, teamId, squadName } = assignTeamSchema.parse(req.body);
    const result = await prisma.$transaction(async tx => {
      await lockTeam(tx, teamId);
      const team = await tx.tfx_mannschaften.findFirst({
        where: { int_mannschaftenid: teamId, tfx_wettkaempfe: { int_veranstaltungenid: eventId } }
      });
      if (!team) return 'team-not-found' as const;
      if (squadName !== null) {
        const [storedSquad, score, assignedTeam] = await Promise.all([
          tx.tfx_riegen.findUnique({
            where: { int_veranstaltungenid_var_name: { int_veranstaltungenid: eventId, var_name: squadName } }
          }),
          tx.tfx_wertungen.findFirst({
            where: { var_riege: squadName, tfx_wettkaempfe: { int_veranstaltungenid: eventId } },
            select: { int_wertungenid: true }
          }),
          tx.tfx_mannschaften.findFirst({
            where: { var_riege: squadName, tfx_wettkaempfe: { int_veranstaltungenid: eventId } },
            select: { int_mannschaftenid: true }
          })
        ]);
        if (!storedSquad && !score && !assignedTeam) return 'squad-not-found' as const;
        if (!storedSquad) {
          await tx.tfx_riegen.upsert({
            where: { int_veranstaltungenid_var_name: { int_veranstaltungenid: eventId, var_name: squadName } },
            create: { int_veranstaltungenid: eventId, var_name: squadName },
            update: {}
          });
        }
      }

      await tx.tfx_mannschaften.update({
        where: { int_mannschaftenid: teamId },
        data: { var_riege: squadName }
      });
      await synchronizeTeamSquadScores(tx, teamId, squadName);
      return 'ok' as const;
    });

    if (result === 'team-not-found') return res.status(404).json({ message: 'Team not found in event' });
    if (result === 'squad-not-found') return res.status(404).json({ message: 'Squad not found in event' });
    return res.json({ teamId, eventId, squadName });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ message: 'Invalid data', errors: error.issues });
    console.error('Error assigning team to squad:', error);
    return res.status(500).json({ message: 'Failed to assign team to squad' });
  }
});

// Create a new squad
router.post('/create', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const validatedData = createSquadSchema.parse(req.body);
    
    const [event, area, storedSquad] = await Promise.all([
      prisma.tfx_veranstaltungen.findUnique({ where: { int_veranstaltungenid: validatedData.eventId } }),
      validatedData.areaId ? prisma.tfx_bereiche.findUnique({ where: { int_bereicheid: validatedData.areaId } }) : null,
      prisma.tfx_riegen.findUnique({
        where: { int_veranstaltungenid_var_name: { int_veranstaltungenid: validatedData.eventId, var_name: validatedData.name } }
      })
    ]);
    if (!event) return res.status(404).json({ message: 'Event not found' });
    if (validatedData.areaId && !area) return res.status(400).json({ message: 'Area not found' });

    // Include legacy assignments which may not have a stored squad yet.
    const existingSquad = await prisma.$queryRawUnsafe(`
      SELECT COUNT(*) as count
      FROM tfx_wertungen w
      INNER JOIN tfx_wettkaempfe wk ON w.int_wettkaempfeid = wk.int_wettkaempfeid
      WHERE wk.int_veranstaltungenid = $1 AND w.var_riege = $2
    `, validatedData.eventId, validatedData.name);

    const [existingTeam, existingDevice] = await Promise.all([
      prisma.tfx_mannschaften.findFirst({
        where: { var_riege: validatedData.name, tfx_wettkaempfe: { int_veranstaltungenid: validatedData.eventId } },
        select: { int_mannschaftenid: true }
      }),
      prisma.tfx_riegen_x_disziplinen.findFirst({
        where: { int_veranstaltungenid: validatedData.eventId, var_riege: validatedData.name },
        select: { int_riegen_x_disziplinenid: true }
      })
    ]);
    if (storedSquad || (existingSquad as any[])[0].count > 0 || existingTeam || existingDevice) {
      return res.status(400).json({ message: 'Squad name already exists for this event' });
    }

    await prisma.tfx_riegen.create({
      data: {
        int_veranstaltungenid: validatedData.eventId,
        var_name: validatedData.name,
        int_nummer: validatedData.number,
        int_bereicheid: validatedData.areaId,
        var_hintergrundfarbe: validatedData.backgroundColor,
        var_schriftfarbe: validatedData.textColor
      }
    });

    res.status(201).json({
      message: 'Squad created successfully. You can now assign participants to it.',
      squad: {
        id: validatedData.name,
        name: validatedData.name,
        eventId: validatedData.eventId,
        participantCount: 0,
        competitions: [],
        participants: [],
        isVirtual: false
      }
    });

  } catch (error) {
    console.error('Error creating squad:', error);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Squad name already exists for this event' });
    }
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid data', errors: error.issues });
    }
    res.status(500).json({ message: 'Failed to create squad' });
  }
});

// Assign participant to squad
router.post('/assign', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const validatedData = assignParticipantToSquadSchema.parse(req.body);
    
    console.log(`🚀 Attempting to assign participant ${validatedData.participantId} to squad "${validatedData.squadName}" for event ${validatedData.eventId}`);
    
    // Check if participant exists in this event first
    const participantCheck = await prisma.$queryRawUnsafe(`
      SELECT COUNT(*) as count
      FROM tfx_wertungen w
      INNER JOIN tfx_wettkaempfe wk ON w.int_wettkaempfeid = wk.int_wettkaempfeid
      WHERE w.int_teilnehmerid = $1 AND wk.int_veranstaltungenid = $2
        AND w.int_mannschaftenid IS NULL
    `, validatedData.participantId, validatedData.eventId);
    
    const participantExists = (participantCheck as any[])[0].count > 0;
    console.log(`🔍 Participant ${validatedData.participantId} exists in event ${validatedData.eventId}: ${participantExists}`);
    
    if (!participantExists) {
      return res.status(400).json({ 
        message: `Participant ${validatedData.participantId} is not registered for event ${validatedData.eventId}`,
        hint: 'Make sure the participant is properly registered for this event before assigning to a squad'
      });
    }
    
    const updateResult = await prisma.$transaction(async tx => {
      await tx.tfx_riegen.upsert({
        where: { int_veranstaltungenid_var_name: { int_veranstaltungenid: validatedData.eventId, var_name: validatedData.squadName } },
        create: { int_veranstaltungenid: validatedData.eventId, var_name: validatedData.squadName },
        update: {}
      });
      return tx.$queryRawUnsafe(`
      UPDATE tfx_wertungen 
      SET var_riege = $3
      WHERE int_teilnehmerid = $1 
        AND int_mannschaftenid IS NULL
        AND int_wettkaempfeid IN (
          SELECT int_wettkaempfeid 
          FROM tfx_wettkaempfe 
          WHERE int_veranstaltungenid = $2
        )
      `, validatedData.participantId, validatedData.eventId, validatedData.squadName);
    });

    console.log(`📝 Update result:`, updateResult);

    // Verify the assignment worked
    const verifyQuery = await prisma.$queryRawUnsafe(`
      SELECT w.var_riege, COUNT(*) as count
      FROM tfx_wertungen w
      INNER JOIN tfx_wettkaempfe wk ON w.int_wettkaempfeid = wk.int_wettkaempfeid
      WHERE w.int_teilnehmerid = $1 AND wk.int_veranstaltungenid = $2
        AND w.int_mannschaftenid IS NULL
      GROUP BY w.var_riege
    `, validatedData.participantId, validatedData.eventId);
    
    console.log(`✅ Verification: Participant ${validatedData.participantId} squad assignments:`, verifyQuery);

    console.log(`Assigned participant ${validatedData.participantId} to squad "${validatedData.squadName}" for event ${validatedData.eventId}`);

    res.json({
      message: 'Participant assigned to squad successfully',
      participantId: validatedData.participantId,
      squadName: validatedData.squadName,
      eventId: validatedData.eventId
    });

  } catch (error) {
    console.error('Error assigning participant to squad:', error);
    
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid data', errors: error.issues });
    }
    res.status(500).json({ message: 'Failed to assign participant to squad' });
  }
});

// Remove participant from squad (set to unassigned)
router.delete('/unassign', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { participantId, eventId } = req.query;
    
    if (!participantId || !eventId) {
      return res.status(400).json({ message: 'Participant ID and Event ID are required' });
    }

    // Update all wertungen entries for this participant in this event to unassigned
    const updateResult = await prisma.$queryRawUnsafe(`
      UPDATE tfx_wertungen 
      SET var_riege = NULL
      WHERE int_teilnehmerid = $1 
        AND int_mannschaftenid IS NULL
        AND int_wettkaempfeid IN (
          SELECT int_wettkaempfeid 
          FROM tfx_wettkaempfe 
          WHERE int_veranstaltungenid = $2
        )
    `, parseInt(participantId as string), parseInt(eventId as string));

    console.log(`Unassigned participant ${participantId} from squad for event ${eventId}`);

    res.json({
      message: 'Participant unassigned from squad successfully',
      participantId: parseInt(participantId as string),
      eventId: parseInt(eventId as string)
    });

  } catch (error) {
    console.error('Error unassigning participant from squad:', error);
    res.status(500).json({ message: 'Failed to unassign participant from squad' });
  }
});

// Update squad name
router.put('/update', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const validatedData = updateSquadSchema.parse(req.body);
    
    // Check if new squad name already exists for this event
    const existingSquad = await prisma.$queryRawUnsafe(`
      SELECT COUNT(*) as count
      FROM tfx_wertungen w
      INNER JOIN tfx_wettkaempfe wk ON w.int_wettkaempfeid = wk.int_wettkaempfeid
      WHERE wk.int_veranstaltungenid = $1 AND w.var_riege = $2
    `, validatedData.eventId, validatedData.newSquadName);

    const existingTeam = await prisma.tfx_mannschaften.findFirst({
      where: { var_riege: validatedData.newSquadName, tfx_wettkaempfe: { int_veranstaltungenid: validatedData.eventId } },
      select: { int_mannschaftenid: true }
    });
    const storedOld = await prisma.tfx_riegen.findUnique({
      where: { int_veranstaltungenid_var_name: { int_veranstaltungenid: validatedData.eventId, var_name: validatedData.oldSquadName } }
    });
    if (!storedOld) {
      const [oldScore, oldTeam, oldDevice] = await Promise.all([
        prisma.tfx_wertungen.findFirst({
          where: { var_riege: validatedData.oldSquadName, tfx_wettkaempfe: { int_veranstaltungenid: validatedData.eventId } },
          select: { int_wertungenid: true }
        }),
        prisma.tfx_mannschaften.findFirst({
          where: { var_riege: validatedData.oldSquadName, tfx_wettkaempfe: { int_veranstaltungenid: validatedData.eventId } },
          select: { int_mannschaftenid: true }
        }),
        prisma.tfx_riegen_x_disziplinen.findFirst({
          where: { int_veranstaltungenid: validatedData.eventId, var_riege: validatedData.oldSquadName },
          select: { int_riegen_x_disziplinenid: true }
        })
      ]);
      if (!oldScore && !oldTeam && !oldDevice) return res.status(404).json({ message: 'Squad not found' });
    }
    const storedNew = await prisma.tfx_riegen.findUnique({
      where: { int_veranstaltungenid_var_name: { int_veranstaltungenid: validatedData.eventId, var_name: validatedData.newSquadName } }
    });
    const existingDevice = await prisma.tfx_riegen_x_disziplinen.findFirst({
      where: { int_veranstaltungenid: validatedData.eventId, var_riege: validatedData.newSquadName },
      select: { int_riegen_x_disziplinenid: true }
    });
    if (((existingSquad as any[])[0].count > 0 || existingTeam || storedNew || existingDevice) && validatedData.oldSquadName !== validatedData.newSquadName) {
      return res.status(400).json({ message: 'New squad name already exists for this event' });
    }
    if (validatedData.areaId && !await prisma.tfx_bereiche.findUnique({ where: { int_bereicheid: validatedData.areaId } })) {
      return res.status(400).json({ message: 'Area not found' });
    }

    await prisma.$transaction(async tx => {
      const properties = {
        int_nummer: validatedData.number,
        int_bereicheid: validatedData.areaId,
        var_hintergrundfarbe: validatedData.backgroundColor,
        var_schriftfarbe: validatedData.textColor
      };
      if (storedOld) {
        await tx.tfx_riegen.update({
          where: { int_riegenid: storedOld.int_riegenid },
          data: { var_name: validatedData.newSquadName, ...properties }
        });
      } else {
        await tx.tfx_riegen.create({
          data: { int_veranstaltungenid: validatedData.eventId, var_name: validatedData.newSquadName, ...properties }
        });
      }
      await tx.tfx_wertungen.updateMany({
        where: { var_riege: validatedData.oldSquadName, tfx_wettkaempfe: { int_veranstaltungenid: validatedData.eventId } },
        data: { var_riege: validatedData.newSquadName }
      });
      await tx.tfx_mannschaften.updateMany({
        where: { var_riege: validatedData.oldSquadName, tfx_wettkaempfe: { int_veranstaltungenid: validatedData.eventId } },
        data: { var_riege: validatedData.newSquadName }
      });
      await tx.tfx_riegen_x_disziplinen.updateMany({
        where: { int_veranstaltungenid: validatedData.eventId, var_riege: validatedData.oldSquadName },
        data: { var_riege: validatedData.newSquadName }
      });
    });

    console.log(`Updated squad name from "${validatedData.oldSquadName}" to "${validatedData.newSquadName}" for event ${validatedData.eventId}`);

    res.json({
      message: 'Squad name updated successfully',
      oldSquadName: validatedData.oldSquadName,
      newSquadName: validatedData.newSquadName,
      eventId: validatedData.eventId
    });

  } catch (error) {
    console.error('Error updating squad name:', error);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Squad name already exists for this event' });
    }
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid data', errors: error.issues });
    }
    res.status(500).json({ message: 'Failed to update squad name' });
  }
});

// Delete squad (unassign all participants)
router.delete('/delete', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { squadName, eventId } = req.query;
    
    if (!squadName || !eventId) {
      return res.status(400).json({ message: 'Squad name and Event ID are required' });
    }
    const parsedEventId = Number(eventId);
    if (!Number.isInteger(parsedEventId) || parsedEventId <= 0 || typeof squadName !== 'string') {
      return res.status(400).json({ message: 'Valid squad name and event ID are required' });
    }

    // Get participant count before deletion
    const participantCount = await prisma.$queryRawUnsafe(`
      SELECT COUNT(DISTINCT int_teilnehmerid) as count
      FROM tfx_wertungen w
      INNER JOIN tfx_wettkaempfe wk ON w.int_wettkaempfeid = wk.int_wettkaempfeid
      WHERE wk.int_veranstaltungenid = $1 AND w.var_riege = $2
    `, parsedEventId, squadName);
    const deleted = await prisma.$transaction(async tx => {
      await tx.$queryRaw`
        SELECT "int_riegenid" FROM "tfx_riegen"
        WHERE "int_veranstaltungenid" = ${parsedEventId} AND "var_name" = ${squadName}
        FOR UPDATE
      `;
      const deviceCount = await tx.tfx_riegen_x_disziplinen.count({
        where: { int_veranstaltungenid: parsedEventId, var_riege: squadName }
      });
      if (deviceCount > 0) return false;
      await tx.tfx_wertungen.updateMany({
        where: { var_riege: squadName, tfx_wettkaempfe: { int_veranstaltungenid: parsedEventId } },
        data: { var_riege: null }
      });
      await tx.tfx_mannschaften.updateMany({
        where: { var_riege: squadName, tfx_wettkaempfe: { int_veranstaltungenid: parsedEventId } },
        data: { var_riege: null }
      });
      await tx.tfx_riegen.deleteMany({
        where: { int_veranstaltungenid: parsedEventId, var_name: squadName }
      });
      return true;
    }, { isolationLevel: 'Serializable' });
    if (!deleted) return res.status(409).json({ code: 'SQUAD_HAS_DEVICES', message: 'Remove the squad’s device and schedule assignments before deleting it.' });

    console.log(`Deleted squad "${squadName}" for event ${eventId}, unassigned ${(participantCount as any[])[0].count} participants`);

    res.json({
      message: 'Squad deleted successfully',
      squadName: squadName,
      eventId: parseInt(eventId as string),
      unassignedParticipants: Number((participantCount as any[])[0].count)
    });

  } catch (error) {
    console.error('Error deleting squad:', error);
    if (error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === 'P2034' ||
        (error.code === 'P2010' && (error.meta?.code === '40001' || error.meta?.code === '40P01')))) {
      return res.status(409).json({ code: 'SQUAD_CONCURRENT_CHANGE', message: 'Squad assignments changed concurrently. Please retry.' });
    }
    res.status(500).json({ message: 'Failed to delete squad' });
  }
});

// Mark squad as completed for a specific device/discipline
// NOTE: No authenticateToken here — this endpoint must be accessible from the
// jury portal which does not carry auth tokens.
router.post('/complete', async (req, res) => {
  try {
    const { eventId, squadName, disciplineId, status } = req.body;
    
    console.log(`Squad Complete API: eventId=${eventId}, squadName=${squadName}, disciplineId=${disciplineId}, status=${status}`);
    
    if (!eventId || !squadName || !disciplineId || !status) {
      return res.status(400).json({ message: 'All fields are required: eventId, squadName, disciplineId, status' });
    }

    // Find the matching status in the database (case-insensitive + partial match)
    const allStatuses = await prisma.tfx_status.findMany({ orderBy: { int_statusid: 'asc' } });
    const normalizedStatuses = allStatuses.map(s => ({ int_statusid: s.int_statusid, var_name: s.var_name ?? '' }));
    const matchedStatus = findStatusByName(normalizedStatuses, status);

    if (!matchedStatus) {
      console.warn(`⚠️ Squad Complete: No matching status found for name "${status}". Available: ${allStatuses.map(s => s.var_name ?? '').join(', ')}`);
      return res.status(400).json({
        message: `No status found matching "${status}"`,
        availableStatuses: allStatuses.map(s => s.var_name ?? ''),
      });
    }

    // Update tfx_riegen_x_disziplinen for the matching squad-discipline row
    const updated = await prisma.tfx_riegen_x_disziplinen.updateMany({
      where: {
        int_veranstaltungenid: Number(eventId),
        var_riege: String(squadName),
        int_disziplinenid: Number(disciplineId),
      },
      data: {
        int_statusid: matchedStatus.int_statusid,
      },
    });

    console.log(`✅ Squad "${squadName}" marked as "${matchedStatus.var_name}" (id ${matchedStatus.int_statusid}) for discipline ${disciplineId} in event ${eventId}. Updated ${updated.count} rows.`);

    // Emit Socket.IO event so the squad-status page updates in real-time
    const io = req.app.get('io');
    if (io) {
      io.to(`competition-${eventId}`).emit('squad-status-updated', {
        eventId: Number(eventId),
        squadName,
        disciplineId: Number(disciplineId),
        statusId: matchedStatus.int_statusid,
        statusName: matchedStatus.var_name,
      });
    }

    res.json({
      success: true,
      message: 'Squad marked as completed',
      eventId: Number(eventId),
      squadName,
      disciplineId: Number(disciplineId),
      statusId: matchedStatus.int_statusid,
      statusName: matchedStatus.var_name,
      updatedRows: updated.count,
      timestamp: new Date().toISOString(),
    });

  } catch (error) {
    console.error('Error marking squad as complete:', error);
    res.status(500).json({ message: 'Failed to mark squad as complete' });
  }
});

export default router;
