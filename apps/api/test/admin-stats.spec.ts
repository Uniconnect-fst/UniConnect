import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });
const DAY = 86_400_000;

const eventIn = (days: number, over: Record<string, unknown> = {}) => {
  const start = Date.now() + days * DAY;
  return {
    title: `Événement J${days}`,
    description: '',
    location: 'B12',
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 3_600_000).toISOString(),
    registrationDeadline: new Date(start - 3_600_000).toISOString(),
    capacity: 10,
    ...over,
  };
};

describe('US23 - tableau de bord de l’administration', () => {
  it('compte les utilisateurs, les clubs actifs, les événements à venir (clubs actifs, non annulés) et les signalements ouverts', async () => {
    const ctx = setup({}, ['root@fst.utm.tn']);
    const { app, users } = ctx;
    for (const id of ['root', 'rania', 'ines', 'nour']) await request(app).get('/api/me').set(auth(id));
    const user = (id: string) => users.users.find((u) => u.clerkId === id)!;
    const create = async (name: string, resp: string) =>
      (await request(app).post('/api/admin/clubs').set(auth('root')).send({ name, category: 'tech', responsableId: user(resp).id })).body
        .club as { id: string };
    const robotique = await create('Club Robotique', 'rania');
    const theatre = await create('Club Théâtre', 'ines');

    const make = (clubId: string, who: string, body: object) =>
      request(app).post(`/api/manage/clubs/${clubId}/events`).set(auth(who)).send(body);
    await make(robotique.id, 'rania', eventIn(3));
    const cancelled = (await make(robotique.id, 'rania', eventIn(4))).body.event as { id: string };
    await request(app).post(`/api/manage/clubs/${robotique.id}/events/${cancelled.id}/cancel`).set(auth('rania'));
    await make(theatre.id, 'ines', eventIn(5));
    const post = (await request(app).post(`/api/manage/clubs/${theatre.id}/posts`).set(auth('ines')).send({ title: 'Annonce', content: 'Contenu' })).body.post as { id: string };
    await request(app).post('/api/reports').set(auth('nour')).send({ targetType: 'post', targetId: post.id, reason: 'spam' });
    await request(app).patch(`/api/admin/clubs/${theatre.id}/status`).set(auth('root')).send({ isActive: false });

    const res = await request(app).get('/api/admin/stats').set(auth('root'));
    expect(res.status).toBe(200);
    expect(res.body.stats).toEqual({ users: 4, activeClubs: 1, upcomingEvents: 1, openReports: 1 });
  });

  it('réservé aux administrateurs', async () => {
    const { app } = setup({}, ['root@fst.utm.tn']);
    await request(app).get('/api/me').set(auth('nour'));
    expect((await request(app).get('/api/admin/stats')).status).toBe(401);
    expect((await request(app).get('/api/admin/stats').set(auth('nour'))).status).toBe(403);
  });
});
