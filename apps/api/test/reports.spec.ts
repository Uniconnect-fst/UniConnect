import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

/** Club Robotique (responsable « rania ») avec une annonce ; « sami » et « lina » sont des étudiants. */
async function withContent() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'sami', 'lina']) {
    await request(ctx.app).get('/api/me').set(auth(id));
  }
  const user = (id: string) => ctx.users.users.find((u) => u.clerkId === id)!;
  const club = (
    await request(ctx.app)
      .post('/api/admin/clubs')
      .set(auth('root'))
      .send({ name: 'Club Robotique', category: 'tech', responsableId: user('rania').id })
  ).body.club as { id: string };
  const post = (
    await request(ctx.app)
      .post(`/api/manage/clubs/${club.id}/posts`)
      .set(auth('rania'))
      .send({ title: 'Grande promo', content: 'Achetez maintenant !' })
  ).body.post as { id: string };
  const eventId = crypto.randomUUID();
  ctx.reports.eventIds.add(eventId);
  return { ...ctx, user, club, post, eventId };
}

const report = (app: Parameters<typeof request>[0], who: string, body: Record<string, unknown>) =>
  request(app).post('/api/reports').set(auth(who)).send(body);

describe('US21 - signaler un contenu', () => {
  it('signale une annonce avec un motif et un commentaire (201)', async () => {
    const { app, post, reports, user } = await withContent();
    const res = await report(app, 'sami', {
      targetType: 'post',
      targetId: post.id,
      reason: 'spam',
      comment: 'Publicité sans rapport avec le club',
    });
    expect(res.status).toBe(201);
    expect(res.body.report).toMatchObject({
      targetType: 'post',
      targetId: post.id,
      reason: 'spam',
      comment: 'Publicité sans rapport avec le club',
      status: 'ouvert',
    });
    // L'auteur du signalement est enregistré mais n'est pas renvoyé.
    expect(res.body.report.reporterId).toBeUndefined();
    expect(reports.reports[0]!.reporterId).toBe(user('sami').id);
  });

  it('un événement ou un club peuvent aussi être signalés ; commentaire facultatif', async () => {
    const { app, club, eventId } = await withContent();
    expect((await report(app, 'sami', { targetType: 'event', targetId: eventId, reason: 'fausse_information' })).status).toBe(
      201,
    );
    const res = await report(app, 'sami', { targetType: 'club', targetId: club.id, reason: 'harcelement' });
    expect(res.status).toBe(201);
    expect(res.body.report.comment).toBeNull();
  });

  it('valide le motif ; « autre » exige un commentaire (400)', async () => {
    const { app, post } = await withContent();
    for (const body of [
      { targetType: 'post', targetId: post.id, reason: 'pas-un-motif' },
      { targetType: 'post', targetId: post.id, reason: 'autre' },
      { targetType: 'utilisateur', targetId: post.id, reason: 'spam' },
    ]) {
      const res = await report(app, 'sami', body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION');
    }
  });

  it('404 si le contenu n’existe pas', async () => {
    const { app } = await withContent();
    const res = await report(app, 'sami', { targetType: 'post', targetId: crypto.randomUUID(), reason: 'spam' });
    expect(res.status).toBe(404);
  });
});

describe('US21 - un même contenu ne peut être signalé qu’une fois par utilisateur', () => {
  it('409 au second signalement du même utilisateur, quel que soit le motif', async () => {
    const { app, post } = await withContent();
    expect((await report(app, 'sami', { targetType: 'post', targetId: post.id, reason: 'spam' })).status).toBe(201);
    const again = await report(app, 'sami', { targetType: 'post', targetId: post.id, reason: 'harcelement' });
    expect(again.status).toBe(409);
    expect(again.body.error).toMatchObject({ code: 'ALREADY_REPORTED', message: 'Vous avez déjà signalé ce contenu' });
  });

  it('un autre utilisateur peut signaler le même contenu', async () => {
    const { app, post, reports } = await withContent();
    await report(app, 'sami', { targetType: 'post', targetId: post.id, reason: 'spam' });
    expect((await report(app, 'lina', { targetType: 'post', targetId: post.id, reason: 'spam' })).status).toBe(201);
    expect(reports.reports).toHaveLength(2);
  });
});

describe('US21 - accès', () => {
  it('401 sans connexion', async () => {
    const { app, post } = await withContent();
    const res = await request(app).post('/api/reports').send({ targetType: 'post', targetId: post.id, reason: 'spam' });
    expect(res.status).toBe(401);
  });
});
