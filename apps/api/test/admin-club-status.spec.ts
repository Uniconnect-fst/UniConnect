import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

async function withClub() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'nour']) await request(ctx.app).get('/api/me').set(auth(id));
  const user = (id: string) => ctx.users.users.find((u) => u.clerkId === id)!;
  const club = (
    await request(ctx.app)
      .post('/api/admin/clubs')
      .set(auth('root'))
      .send({ name: 'Club Robotique', category: 'tech', responsableId: user('rania').id })
  ).body.club as { id: string; slug: string };
  return { ...ctx, user, club };
}

describe('US18 - désactiver ou réactiver un club', () => {
  it('un club désactivé disparaît de l’annuaire, de l’agenda et de sa page ; l’administrateur le voit encore', async () => {
    const { app, club } = await withClub();
    const day = 86_400_000;
    const start = new Date(Date.now() + 3 * day).toISOString();
    await request(app)
      .post(`/api/manage/clubs/${club.id}/events`)
      .set(auth('rania'))
      .send({
        title: 'Atelier',
        description: '',
        location: 'B12',
        startsAt: start,
        endsAt: new Date(Date.parse(start) + 3_600_000).toISOString(),
        registrationDeadline: new Date(Date.parse(start) - 3_600_000).toISOString(),
        capacity: 10,
      });

    const off = await request(app).patch(`/api/admin/clubs/${club.id}/status`).set(auth('root')).send({ isActive: false });
    expect(off.status).toBe(200);
    expect(off.body.club).toMatchObject({ id: club.id, isActive: false });

    expect((await request(app).get('/api/clubs')).body.clubs).toEqual([]);
    expect((await request(app).get('/api/events')).body.events).toEqual([]);
    expect((await request(app).get(`/api/clubs/by-slug/${club.slug}`)).status).toBe(404);
    expect((await request(app).get('/api/clubs').set(auth('root'))).body.clubs).toHaveLength(1);
    expect((await request(app).get(`/api/clubs/by-slug/${club.slug}`).set(auth('root'))).status).toBe(200);
  });

  it('la réactivation rend tout visible sans perte de données', async () => {
    const { app, club, posts } = await withClub();
    await request(app).post(`/api/manage/clubs/${club.id}/posts`).set(auth('rania')).send({ title: 'Bienvenue', content: 'Bonjour à tous.' });
    await request(app).patch(`/api/admin/clubs/${club.id}/status`).set(auth('root')).send({ isActive: false });
    const on = await request(app).patch(`/api/admin/clubs/${club.id}/status`).set(auth('root')).send({ isActive: true });
    expect(on.body.club.isActive).toBe(true);

    const page = await request(app).get(`/api/clubs/by-slug/${club.slug}`);
    expect(page.status).toBe(200);
    expect(page.body.posts.map((p: { title: string }) => p.title)).toEqual(['Bienvenue']);
    expect(posts.posts).toHaveLength(1);
  });

  it('le responsable n’a plus accès à la gestion d’un club désactivé', async () => {
    const { app, club } = await withClub();
    expect((await request(app).get('/api/me').set(auth('rania'))).body.user.managedClubIds).toEqual([club.id]);
    await request(app).patch(`/api/admin/clubs/${club.id}/status`).set(auth('root')).send({ isActive: false });
    expect((await request(app).get('/api/me').set(auth('rania'))).body.user.managedClubIds).toEqual([]);
  });

  it('réservé aux administrateurs ; club inconnu ou identifiant invalide', async () => {
    const { app, club } = await withClub();
    const send = (who: string, id: string, body: object) =>
      request(app).patch(`/api/admin/clubs/${id}/status`).set(auth(who)).send(body);
    expect((await send('rania', club.id, { isActive: false })).status).toBe(403);
    expect((await send('nour', club.id, { isActive: false })).status).toBe(403);
    expect((await send('root', crypto.randomUUID(), { isActive: false })).status).toBe(404);
    expect((await send('root', 'pas-un-uuid', { isActive: false })).status).toBe(400);
    expect((await send('root', club.id, { isActive: 'non' })).status).toBe(400);
  });
});
