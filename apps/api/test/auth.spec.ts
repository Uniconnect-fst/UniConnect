import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

describe('GET /api/health', () => {
  it('est public', async () => {
    const { app } = setup();
    expect((await request(app).get('/api/health')).body).toEqual({ status: 'ok' });
  });
});

describe('US01 - comptes', () => {
  it('401 sans jeton', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('cree l utilisateur local (etudiant) a la premiere connexion', async () => {
    const { app, users } = setup();
    const res = await request(app).get('/api/me').set('Authorization', 'Bearer alice');
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: 'alice@fst.utm.tn', role: 'etudiant', status: 'actif' });
    expect(users.users).toHaveLength(1);
    await request(app).get('/api/me').set('Authorization', 'Bearer alice');
    expect(users.users).toHaveLength(1);
  });

  it('refuse un e-mail non verifie', async () => {
    const { app, users } = setup({ bob: { emailVerified: false } });
    const res = await request(app).get('/api/me').set('Authorization', 'Bearer bob');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('EMAIL_NOT_VERIFIED');
    expect(users.users).toHaveLength(0);
  });

  it('refuse un compte suspendu', async () => {
    const { app, users } = setup();
    await request(app).get('/api/me').set('Authorization', 'Bearer carl');
    users.users[0]!.status = 'suspendu';
    const res = await request(app).get('/api/me').set('Authorization', 'Bearer carl');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('promeut les e-mails d amorcage en administrateur', async () => {
    const { app } = setup({}, ['root@fst.utm.tn']);
    const res = await request(app).get('/api/me').set('Authorization', 'Bearer root');
    expect(res.body.user.role).toBe('administrateur');
  });
});
describe('Erreurs de requête', () => {
  it('un JSON mal formé renvoie 400, pas 500', async () => {
    const { app } = setup();
    const res = await request(app)
      .post('/api/reports')
      .set({ Authorization: 'Bearer alice', 'Content-Type': 'application/json' })
      .send('{ pas du json');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });
});
