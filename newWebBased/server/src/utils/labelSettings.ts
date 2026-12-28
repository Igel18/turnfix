import type { Prisma } from '@prisma/client';

export async function lockLabelSettings(tx: Prisma.TransactionClient) {
  // Create the singleton atomically, then lock it until the transaction completes.
  await tx.tfx_etiketten_einstellungen.createMany({
    data: { int_id: 1 },
    skipDuplicates: true,
  });
  return tx.tfx_etiketten_einstellungen.update({
    where: { int_id: 1 },
    data: { int_id: 1 },
  });
}
