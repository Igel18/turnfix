import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export function createJuryAccess(user, password, url) {
  if (!user || user.includes(':') || !password || !url) {
    throw new Error('Render jury service requires user, password and external URL');
  }
  const origin = new URL(url).origin;
  if (!origin.startsWith('https://')) throw new Error('Jury URL must use HTTPS');
  const expected = createHash('sha256').update(`${user}:${password}`).digest();
  const session = createHmac('sha256', password).update(`turnfix-jury:${user}`).digest('hex');
  const authorizedBasic = req => {
    const header = req.headers.authorization;
    if (!header || !/^Basic [A-Za-z0-9+/]+={0,2}$/i.test(header)) return false;
    const actual = createHash('sha256').update(Buffer.from(header.slice(6), 'base64')).digest();
    return timingSafeEqual(expected, actual);
  };
  const authorized = req => {
    if (authorizedBasic(req)) return true;
    const cookie = req.headers.cookie?.split(';').map(part => part.trim())
      .find(part => part.startsWith('turnfix_jury='))?.slice('turnfix_jury='.length);
    if (!cookie || !/^[a-f0-9]{64}$/.test(cookie)) return false;
    return timingSafeEqual(Buffer.from(session, 'hex'), Buffer.from(cookie, 'hex'));
  };
  const validOrigin = (req, required) => req.headers.origin ? req.headers.origin === origin : !required;
  return { origin, authorized, authorizedBasic, validOrigin, sessionCookie: `turnfix_jury=${session}; Path=/; HttpOnly; Secure; SameSite=Strict` };
}
