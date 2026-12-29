import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createJuryAccess } from './renderAccess.js';

describe('Render jury access', () => {
  const origin = 'https://jury.example.com';
  const access = createJuryAccess('jury', 'password', origin);
  const auth = `Basic ${Buffer.from('jury:password').toString('base64')}`;

  it('requires configured HTTPS credentials', () => {
    assert.throws(() => createJuryAccess('jury', '', origin));
    assert.throws(() => createJuryAccess('jury', 'password', 'http://jury.example.com'));
    assert.equal(access.authorized({ headers: { authorization: auth } }), true);
    assert.equal(access.authorized({ headers: { authorization: 'Basic d3Jvbmc6d3Jvbmc=' } }), false);
    assert.equal(access.authorized({ headers: { cookie: access.sessionCookie.split(';')[0] } }), true);
    assert.equal(access.authorized({ headers: { cookie: `turnfix_jury=${'0'.repeat(64)}` } }), false);
    assert.match(access.sessionCookie, /HttpOnly; Secure; SameSite=Strict/);
  });

  it('rejects foreign origins and requires one for writes and upgrades', () => {
    assert.equal(access.validOrigin({ headers: { origin } }, true), true);
    assert.equal(access.validOrigin({ headers: { origin: 'https://evil.example' } }, false), false);
    assert.equal(access.validOrigin({ headers: {} }, true), false);
    assert.equal(access.validOrigin({ headers: {} }, false), true);
  });
});
