import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

/** Admin « root », responsable « rania » du Club Robotique, étudiants « sami » et « lina », autre responsable « omar ». */
async function withClubAndRequests() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'sami', 'lina', 'omar']) {
    await request(ctx.app).get('/api/me').set(auth(id));
  }
  const user = (id: string) => ctx.users.users.find((u) => u.clerkId === id)!;
  const createClub = async (name: string, responsable: string) =>
    (
      await request(ctx.app)
        .post('/api/admin/clubs')
        .set(auth('root'))
        .send({ name, category: 'tech', responsableId: user(responsable).id })
    ).body.club as { id: string };
  const robotique = await createClub('Club Robotique', 'rania');
  const theatre = await createClub('Club Théâtre', 'omar');

  const samiReq = ctx.memberships.addRequest(robotique.id, user('sami').id, 'J’adore les robots', '2026-11-10T09:00:00Z');
  const linaReq = ctx.memberships.addRequest(robotique.id, user('lina').id, null, '2026-11-12T09:00:00Z');
  return { ...ctx, user, robotique, theatre, samiReq, linaReq };
}

const requestsUrl = (clubId: string) => `/api/manage/clubs/${clubId}/requests`;
const decisionUrl = (clubId: string, requestId: string) => `${requestsUrl(clubId)}/${requestId}/decision`;

describe('US08 - liste des demandes en attente', () => {
  it('le responsable voit les demandes de son club avec le message, de la plus ancienne à la plus récente', async () => {
    const { app, robotique } = await withClubAndRequests();
    const res = await request(app).get(requestsUrl(robotique.id)).set(auth('rania'));
    expect(res.status).toBe(200);
    expect(res.body.requests.map((r: { student: { email: string } }) => r.student.email)).toEqual([
      'sami@fst.utm.tn',
      'lina@fst.utm.tn',
    ]);
    expect(res.body.requests[0].message).toBe('J’adore les robots');
  });

  it('les demandes déjà traitées ne sont plus listées', async () => {
    const { app, robotique, samiReq } = await withClubAndRequests();
    await request(app).post(decisionUrl(robotique.id, samiReq.id)).set(auth('rania')).send({ decision: 'accepte' });
    const res = await request(app).get(requestsUrl(robotique.id)).set(auth('rania'));
    expect(res.body.requests).toHaveLength(1);
  });

  it('liste les clubs gérés pour le sélecteur', async () => {
    const { app } = await withClubAndRequests();
    const res = await request(app).get('/api/manage/clubs').set(auth('rania'));
    expect(res.status).toBe(200);
    expect(res.body.clubs.map((c: { name: string }) => c.name)).toEqual(['Club Robotique']);
  });
});

describe('US08 - accepter / refuser', () => {
  it('accepter enregistre la décision, son auteur et sa date', async () => {
    const { app, robotique, samiReq, memberships, user } = await withClubAndRequests();
    const res = await request(app)
      .post(decisionUrl(robotique.id, samiReq.id))
      .set(auth('rania'))
      .send({ decision: 'accepte' });
    expect(res.status).toBe(200);
    expect(res.body.request).toMatchObject({ id: samiReq.id, status: 'accepte' });
    expect(res.body.request.decidedAt).toBeTruthy();
    const stored = memberships.rows.find((r) => r.id === samiReq.id)!;
    expect(stored.decidedBy).toBe(user('rania').id);
  });

  it('refuser fonctionne de la même façon', async () => {
    const { app, robotique, linaReq } = await withClubAndRequests();
    const res = await request(app)
      .post(decisionUrl(robotique.id, linaReq.id))
      .set(auth('rania'))
      .send({ decision: 'refuse' });
    expect(res.status).toBe(200);
    expect(res.body.request.status).toBe('refuse');
  });

  it('une demande ne peut être traitée qu’une seule fois (409)', async () => {
    const { app, robotique, samiReq } = await withClubAndRequests();
    await request(app).post(decisionUrl(robotique.id, samiReq.id)).set(auth('rania')).send({ decision: 'accepte' });
    const again = await request(app)
      .post(decisionUrl(robotique.id, samiReq.id))
      .set(auth('rania'))
      .send({ decision: 'refuse' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_DECIDED');
  });

  it('décision invalide (400) et demande inconnue ou d’un autre club (404)', async () => {
    const { app, robotique, theatre, samiReq } = await withClubAndRequests();
    const bad = await request(app)
      .post(decisionUrl(robotique.id, samiReq.id))
      .set(auth('rania'))
      .send({ decision: 'peut-etre' });
    expect(bad.status).toBe(400);
    const unknown = await request(app)
      .post(decisionUrl(robotique.id, crypto.randomUUID()))
      .set(auth('rania'))
      .send({ decision: 'accepte' });
    expect(unknown.status).toBe(404);
    // Le responsable du Théâtre ne peut pas trancher une demande du Club Robotique via son propre club.
    const otherClub = await request(app)
      .post(decisionUrl(theatre.id, samiReq.id))
      .set(auth('omar'))
      .send({ decision: 'accepte' });
    expect(otherClub.status).toBe(404);
  });
});

describe('US08 - accès limité aux responsables de CE club et aux administrateurs', () => {
  it('403 pour un étudiant et pour le responsable d’un autre club', async () => {
    const { app, robotique, samiReq } = await withClubAndRequests();
    for (const who of ['sami', 'omar']) {
      expect((await request(app).get(requestsUrl(robotique.id)).set(auth(who))).status).toBe(403);
      const post = await request(app)
        .post(decisionUrl(robotique.id, samiReq.id))
        .set(auth(who))
        .send({ decision: 'accepte' });
      expect(post.status).toBe(403);
    }
    expect((await request(app).get('/api/manage/clubs').set(auth('sami'))).status).toBe(403);
  });

  it('un administrateur peut voir et trancher les demandes de n’importe quel club', async () => {
    const { app, robotique, linaReq } = await withClubAndRequests();
    expect((await request(app).get(requestsUrl(robotique.id)).set(auth('root'))).status).toBe(200);
    const res = await request(app)
      .post(decisionUrl(robotique.id, linaReq.id))
      .set(auth('root'))
      .send({ decision: 'accepte' });
    expect(res.status).toBe(200);
  });

  it('401 sans connexion, 400 si l’identifiant de club est invalide', async () => {
    const { app, robotique } = await withClubAndRequests();
    expect((await request(app).get(requestsUrl(robotique.id))).status).toBe(401);
    expect((await request(app).get(requestsUrl('pas-un-uuid')).set(auth('root'))).status).toBe(400);
  });
});
