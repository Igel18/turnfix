const fs = require('fs/promises');
const path = require('path');

class MigrationHistoryError extends Error {}

async function checkHistory(client) {
  const tables = await client.$queryRaw`
    SELECT tablename FROM pg_tables
    WHERE schemaname = current_schema() AND tablename = '_prisma_migrations'
  `;
  if (tables.length === 0) {
    throw new MigrationHistoryError('Database has no Prisma migration history. Check the schema and baseline it before updating.');
  }
  const rows = await client.$queryRaw`SELECT EXISTS (SELECT 1 FROM "_prisma_migrations") AS present`;
  if (!rows[0]?.present) {
    throw new MigrationHistoryError('Database migration history is empty. Check the schema and baseline it before updating.');
  }
}

if (require.main === module) {
  const [installDir, resultFile] = process.argv.slice(2);
  Promise.resolve().then(async () => {
    const root = path.join(installDir, 'server');
    const dotenv = require(path.join(root, 'node_modules', 'dotenv'));
    const env = dotenv.parse(await fs.readFile(path.join(root, '.env')));
    if (!env.DATABASE_URL) throw new MigrationHistoryError('DATABASE_URL is missing from the existing server configuration.');
    const { PrismaClient } = require(path.join(root, 'node_modules', '@prisma', 'client'));
    const client = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
    try {
      await checkHistory(client);
    } finally {
      await client.$disconnect();
    }
  }).catch(async error => {
    const message = error instanceof MigrationHistoryError
      ? error.message
      : 'Could not check the database migration history. Check the connection and permissions.';
    if (resultFile) await fs.writeFile(resultFile, message, 'utf8');
    else console.error(message);
    process.exitCode = 1;
  });
}

module.exports = { checkHistory };
