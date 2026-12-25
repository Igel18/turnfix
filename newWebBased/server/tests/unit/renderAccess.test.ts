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
});
