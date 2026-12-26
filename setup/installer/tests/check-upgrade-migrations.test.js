const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkHistory } = require('../scripts/check-upgrade-migrations');

test('rejects a database without migration history before an upgrade', async () => {
  const client = { $queryRaw: async () => [] };
  await assert.rejects(checkHistory(client), /no Prisma migration history/);
});

test('rejects an empty migration history', async () => {
  let call = 0;
  const client = { $queryRaw: async () => ++call === 1 ? [{ tablename: '_prisma_migrations' }] : [{ present: false }] };
  await assert.rejects(checkHistory(client), /migration history is empty/);
});

test('allows an existing migration history to proceed to migrate deploy', async () => {
  let call = 0;
  const client = { $queryRaw: async () => ++call === 1 ? [{ tablename: '_prisma_migrations' }] : [{ present: true }] };
  await checkHistory(client);
});
