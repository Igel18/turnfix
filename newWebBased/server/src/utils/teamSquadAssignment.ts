import type { Prisma } from '@prisma/client';

export async function synchronizeTeamSquadScores(
  tx: Prisma.TransactionClient,
  teamId: number,
  squadName: string | null
): Promise<void> {
  const team = await tx.tfx_mannschaften.findUniqueOrThrow({
    where: { int_mannschaftenid: teamId },
    include: {
      tfx_man_x_teilnehmer: true,
      tfx_wettkaempfe: { include: { tfx_veranstaltungen: true } }
    }
  });

  await tx.tfx_wertungen.updateMany({
    where: { int_mannschaftenid: teamId },
    data: { var_riege: squadName }
  });

  for (const member of team.tfx_man_x_teilnehmer) {
    const round = member.int_runde ?? team.tfx_wettkaempfe.tfx_veranstaltungen.int_runde ?? 1;
    const score = await tx.tfx_wertungen.findFirst({
      where: {
        int_mannschaftenid: teamId,
        int_teilnehmerid: member.int_teilnehmerid,
        int_wettkaempfeid: team.int_wettkaempfeid,
        OR: [{ int_runde: round }, ...(round === 1 ? [{ int_runde: null }] : [])]
      },
      select: { int_wertungenid: true }
    });

    if (!score) {
      await tx.tfx_wertungen.create({
        data: {
          int_mannschaftenid: teamId,
          int_teilnehmerid: member.int_teilnehmerid,
          int_wettkaempfeid: team.int_wettkaempfeid,
          int_runde: round,
          int_statusid: 1,
          var_riege: squadName
        }
      });
    }
  }
}
