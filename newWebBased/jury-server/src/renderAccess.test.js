import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createJuryAccess } from './renderAccess.js';
import { isAllowedApiRequest } from './juryApiAllowlist.js';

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

  describe('jury API allowlist', () => {
    it('permits only reading exercise materials and their files', () => {
      assert.equal(isAllowedApiRequest('GET', '/api/exercise-catalog/exercises/7/material'), true);
      assert.equal(isAllowedApiRequest('GET', '/api/exercise-catalog/material-attachments/81?download=1'), true);
      assert.equal(isAllowedApiRequest('PUT', '/api/exercise-catalog/exercises/7/material'), false);
      assert.equal(isAllowedApiRequest('POST', '/api/exercise-catalog/exercises/7/material-attachments'), false);
      assert.equal(isAllowedApiRequest('DELETE', '/api/exercise-catalog/material-attachments/81'), false);
      assert.equal(isAllowedApiRequest('GET', '/api/exercise-catalog/material-attachments/abc'), false);
    });
    it('permits reading exercise images but not changing the catalog', () => {
      assert.equal(isAllowedApiRequest('GET', '/api/exercise-catalog/images/81'), true);
      assert.equal(isAllowedApiRequest('DELETE', '/api/exercise-catalog/images/81'), false);
      assert.equal(isAllowedApiRequest('POST', '/api/exercise-catalog/exercises/7/images'), false);
      assert.equal(isAllowedApiRequest('GET', '/api/exercise-catalog/programs'), false);
    });
    it('permits metadata but never attachment operations', () => {
      assert.equal(isAllowedApiRequest('GET', '/api/apparatus-metadata/7/8'), true);
      assert.equal(isAllowedApiRequest('PUT', '/api/apparatus-metadata/7/8'), true);
      assert.equal(isAllowedApiRequest('POST', '/api/apparatus-metadata/7/8'), false);
      assert.equal(isAllowedApiRequest('GET', '/api/apparatus-metadata/7/8/attachments'), false);
      assert.equal(isAllowedApiRequest('GET', '/api/apparatus-attachments/7'), false);
    });
    it('allows only reading an event judge assignment collection', () => {
      assert.equal(isAllowedApiRequest('GET', '/api/judge-assignments/7'), true);
      assert.equal(isAllowedApiRequest('GET', '/api/judge-assignments/7?x=1'), true);
      assert.equal(isAllowedApiRequest('POST', '/api/judge-assignments/7'), false);
      assert.equal(isAllowedApiRequest('PUT', '/api/judge-assignments/7/8'), false);
      assert.equal(isAllowedApiRequest('DELETE', '/api/judge-assignments/7/8'), false);
      assert.equal(isAllowedApiRequest('GET', '/api/judge-assignments/7/8'), false);
    });
  });

  it('rejects foreign origins and requires one for writes and upgrades', () => {
    assert.equal(access.validOrigin({ headers: { origin } }, true), true);
    assert.equal(access.validOrigin({ headers: { origin: 'https://evil.example' } }, false), false);
    assert.equal(access.validOrigin({ headers: {} }, true), false);
    assert.equal(access.validOrigin({ headers: {} }, false), true);
  });
});
