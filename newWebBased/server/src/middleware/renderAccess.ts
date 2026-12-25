import { createHash, timingSafeEqual } from 'crypto';
import { RequestHandler } from 'express';
import { IncomingMessage } from 'http';

export function createRenderAccess(user: string | undefined, password: string | undefined, url: string | undefined) {
  if (!user || user.includes(':') || !password || !url) {
    throw new Error('Render requires TURNFIX_DEMO_USER, TURNFIX_DEMO_PASSWORD and RENDER_EXTERNAL_URL');
  }
  const origin = new URL(url).origin;
  if (!origin.startsWith('https://')) {
    throw new Error('RENDER_EXTERNAL_URL must use HTTPS');
  }
  const expected = createHash('sha256').update(`${user}:${password}`).digest();

  function authorized(req: IncomingMessage): boolean {
    const header = req.headers.authorization;
    if (!header || !/^Basic [A-Za-z0-9+/]+={0,2}$/i.test(header)) return false;
    const credentials = Buffer.from(header.slice(6), 'base64');
    const actual = createHash('sha256').update(credentials).digest();
    return timingSafeEqual(expected, actual);
  }

  function sameOrigin(req: IncomingMessage, required: boolean): boolean {
    const requestOrigin = req.headers.origin;
    return requestOrigin ? requestOrigin === origin : !required;
  }

  const middleware: RequestHandler = (req, res, next) => {
    if (req.method === 'GET' && req.path === '/health') return next();
    if (!authorized(req)) {
      res.set('WWW-Authenticate', 'Basic realm="TurnFix Demo", charset="UTF-8"');
      return res.status(401).send('Authentication required');
    }
    if (!sameOrigin(req, !['GET', 'HEAD', 'OPTIONS'].includes(req.method))) {
      return res.status(403).send('Invalid request origin');
    }
    return next();
  };

  return {
    middleware,
    allowSocket: (req: IncomingMessage) => authorized(req) && sameOrigin(req, true),
  };
}
