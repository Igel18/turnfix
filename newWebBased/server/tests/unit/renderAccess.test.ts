import express from 'express';
import { createServer } from 'http';
import request from 'supertest';
import { Server } from 'socket.io';
import { createRenderAccess } from '../../src/middleware/renderAccess';

const origin = 'https://turnfix.example.com';
const credentials = `Basic ${Buffer.from('turnfix:long-password').toString('base64')}`;

describe('Render demo access', () => {
  const access = createRenderAccess('turnfix', 'long-password', origin);
  const app = express();
  app.use(access.middleware);
  app.get('/health', (_req, res) => res.sendStatus(200));
  app.get('/api/events', (_req, res) => res.sendStatus(200));
  app.post('/api/events', (_req, res) => res.sendStatus(200));

  it('fails closed when the Render configuration is incomplete or insecure', () => {
    expect(() => createRenderAccess('turnfix', '', origin)).toThrow();
    expect(() => createRenderAccess('turnfix', 'password', 'http://example.com')).toThrow();
  });

  it('only exposes the health check without credentials', async () => {
    await request(app).get('/health').expect(200);
    await request(app).get('/api/events').expect(401);
    await request(app).get('/api/events').set('Authorization', 'Basic d3Jvbmc6d3Jvbmc=').expect(401);
    await request(app).get('/api/events').set('Authorization', credentials).expect(200);
  });

  it('requires the configured origin for state-changing requests', async () => {
    await request(app).post('/api/events').set('Authorization', credentials).expect(403);
    await request(app).post('/api/events').set('Authorization', credentials).set('Origin', 'https://evil.example').expect(403);
    await request(app).post('/api/events').set('Authorization', credentials).set('Origin', origin).expect(200);
  });

  it('checks credentials and origin on the Socket.IO handshake', async () => {
    const server = createServer(app);
    const io = new Server(server, {
      allowRequest: (req, callback) => callback(null, access.allowSocket(req)),
    });

    try {
      const path = '/socket.io/?EIO=4&transport=polling';
      await request(server).get(path).set('Origin', origin).expect(403);
      await request(server).get(path).set('Authorization', credentials).set('Origin', 'https://evil.example').expect(403);
      await request(server).get(path).set('Authorization', credentials).set('Origin', origin).expect(200);
    } finally {
      io.close();
    }
  });

  it('limits the jury service token to jury endpoints and its configured origin', async () => {
    const juryOrigin = 'https://jury.example.com';
    const juryAccess = createRenderAccess('turnfix', 'long-password', origin, 'jury-secret', juryOrigin);
    const juryApp = express();
    juryApp.use(juryAccess.middleware);
    juryApp.get('/api/events', (_req, res) => res.sendStatus(200));
    juryApp.get('/api/judge-assignments/:eventId', (_req, res) => res.sendStatus(200));
    juryApp.post('/api/judge-assignments/:eventId', (_req, res) => res.sendStatus(200));
    juryApp.get('/api/judge-assignments/:eventId/:assignmentId', (_req, res) => res.sendStatus(200));
    juryApp.get('/api/apparatus-metadata/:evaluationId/:disciplineId', (_req, res) => res.sendStatus(200));
    juryApp.put('/api/apparatus-metadata/:evaluationId/:disciplineId', (_req, res) => res.sendStatus(200));
    juryApp.get('/api/apparatus-attachments/:id', (_req, res) => res.sendStatus(200));
    juryApp.get('/api/exercise-catalog/images/:id', (_req, res) => res.sendStatus(200));
    juryApp.delete('/api/exercise-catalog/images/:id', (_req, res) => res.sendStatus(200));
    juryApp.get('/api/exercise-catalog/programs', (_req, res) => res.sendStatus(200));
    juryApp.get('/api/exercise-catalog/exercises/:id/material', (_req, res) => res.sendStatus(200));
    juryApp.put('/api/exercise-catalog/exercises/:id/material', (_req, res) => res.sendStatus(200));
    juryApp.post('/api/exercise-catalog/exercises/:id/material-attachments', (_req, res) => res.sendStatus(200));
    juryApp.get('/api/exercise-catalog/material-attachments/:id', (_req, res) => res.sendStatus(200));
    juryApp.delete('/api/exercise-catalog/material-attachments/:id', (_req, res) => res.sendStatus(200));
    juryApp.post('/api/scores/create-wertung', (_req, res) => res.sendStatus(200));
    juryApp.post('/api/events', (_req, res) => res.sendStatus(200));
    juryApp.put('/api/squad-disciplines/:squad/:device/status', (_req, res) => res.sendStatus(200));
    const auth = { 'X-Turnfix-Jury-Token': 'jury-secret', Origin: juryOrigin };
    await request(juryApp).get('/api/events').set(auth).expect(200);
    await request(juryApp).get('/api/judge-assignments/7').set(auth).expect(200);
    await request(juryApp).post('/api/judge-assignments/7').set(auth).expect(403);
    await request(juryApp).get('/api/judge-assignments/7/8').set(auth).expect(403);
    await request(juryApp).get('/api/apparatus-metadata/7/8').set(auth).expect(200);
    await request(juryApp).put('/api/apparatus-metadata/7/8').set(auth).expect(200);
    await request(juryApp).get('/api/apparatus-attachments/7').set(auth).expect(403);
    await request(juryApp).get('/api/exercise-catalog/images/81').set(auth).expect(200);
    await request(juryApp).delete('/api/exercise-catalog/images/81').set(auth).expect(403);
    await request(juryApp).get('/api/exercise-catalog/programs').set(auth).expect(403);
    await request(juryApp).get('/api/exercise-catalog/exercises/7/material').set(auth).expect(200);
    await request(juryApp).get('/api/exercise-catalog/material-attachments/81').set(auth).expect(200);
    await request(juryApp).put('/api/exercise-catalog/exercises/7/material').set(auth).expect(403);
    await request(juryApp).post('/api/exercise-catalog/exercises/7/material-attachments').set(auth).expect(403);
    await request(juryApp).delete('/api/exercise-catalog/material-attachments/81').set(auth).expect(403);
    await request(juryApp).post('/api/scores/create-wertung').set(auth).expect(200);
    await request(juryApp).put('/api/squad-disciplines/Blau/1/status?eventId=7').set(auth).expect(200);
    await request(juryApp).post('/api/events').set(auth).expect(403);
    await request(juryApp).get('/api/events').set({ ...auth, Origin: 'https://evil.example' }).expect(403);
    await request(juryApp).get('/api/events').set({ ...auth, 'X-Turnfix-Jury-Token': 'wrong' }).expect(401);
    const server = createServer(juryApp);
    const io = new Server(server, { allowRequest: (req, callback) => callback(null, juryAccess.allowSocket(req)) });
    try {
      await request(server).get('/socket.io/?EIO=4&transport=polling').set(auth).expect(200);
      await request(server).get('/socket.io/?EIO=4&transport=polling').set({ ...auth, Origin: 'https://evil.example' }).expect(403);
    } finally {
      io.close();
    }
  });
});
