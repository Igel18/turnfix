import { createHash, timingSafeEqual } from 'crypto';
import { RequestHandler } from 'express';
import { IncomingMessage } from 'http';

const juryRoutes: Array<[string, RegExp]> = [
  ['GET', /^\/api\/(events|statuses|participant-status|squad-management|squad-disciplines|competitions|scores|discipline-fields|jury-results|app-settings)$/],
  ['GET', /^\/api\/competitions\/\d+\/disciplines$/],
  ['GET', /^\/api\/formulas\/\d+$/],
  ['GET', /^\/api\/time-planning\/(active-squads|durchgaenge|bahn-details|squad-rotation)$/],
  ['GET', /^\/api\/judge-assignments\/\d+$/],
  ['GET', /^\/api\/apparatus-metadata\/\d+\/\d+$/],
  ['GET', /^\/api\/exercise-catalog\/images\/\d+$/],
  ['GET', /^\/api\/exercise-catalog\/exercises\/\d+\/material$/],
  ['GET', /^\/api\/exercise-catalog\/material-attachments\/\d+$/],
  ['POST', /^\/api\/(squad-management\/complete|scores\/save-value|scores\/create-wertung|jury-results)$/],
  ['PUT', /^\/api\/squad-disciplines\/[^/]+\/\d+\/status$/],
  ['PUT', /^\/api\/apparatus-metadata\/\d+\/\d+$/],
];

export function createRenderAccess(user: string | undefined, password: string | undefined, url: string | undefined, juryToken?: string, juryUrl?: string) {
  if (!user || user.includes(':') || !password || !url) {
    throw new Error('Render requires TURNFIX_DEMO_USER, TURNFIX_DEMO_PASSWORD and RENDER_EXTERNAL_URL');
  }
  const origin = new URL(url).origin;
  if (!origin.startsWith('https://')) {
    throw new Error('RENDER_EXTERNAL_URL must use HTTPS');
  }
  const expected = createHash('sha256').update(`${user}:${password}`).digest();
  if (Boolean(juryToken) !== Boolean(juryUrl)) throw new Error('Jury token and URL must be configured together');
  const juryOrigin = juryUrl ? new URL(juryUrl).origin : undefined;
  if (juryOrigin && !juryOrigin.startsWith('https://')) throw new Error('Jury URL must use HTTPS');
  const expectedJury = juryToken ? createHash('sha256').update(juryToken).digest() : undefined;

  function juryAuthorized(req: IncomingMessage): boolean {
    const token = req.headers['x-turnfix-jury-token'];
    return typeof token === 'string' && !!expectedJury &&
      timingSafeEqual(expectedJury, createHash('sha256').update(token).digest());
  }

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
    if (juryAuthorized(req)) {
      if (req.headers.origin !== juryOrigin || !juryRoutes.some(([method, path]) => method === req.method && path.test(req.path))) {
        return res.status(403).send('Forbidden');
      }
      return next();
    }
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
    allowSocket: (req: IncomingMessage) =>
      (authorized(req) && sameOrigin(req, true)) || (juryAuthorized(req) && req.headers.origin === juryOrigin),
  };
}
