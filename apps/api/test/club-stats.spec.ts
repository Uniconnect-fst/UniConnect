import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { lastMonths, memberGrowth, monthKey } from '../src/services/stats.service.js';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const eventIn = (days: number, overrides: Record<string, unknown> = {}) => {
  const start = Date.now() + days * DAY;
  return {
    title: 'Atelier',
    location: 'Salle B12',
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 2 * HOUR).toISOString(),
    registrationDeadline: new Date(start - DAY).toISOString(),
    capacity: 10,
    ...overrides,
  };
};

/** Deux clubs : « rania » gère la Robotique, « karim » gère le Théâtre ; « nour » est étudiante. */
async function withClubs() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'karim', 'nour', 'lina']) {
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
  const theatre = await createClub('Club Théâtre', 'karim');
  const stats = (clubId: string, who: string) =>
    request(ctx.app).get(`/api/manage/clubs/${clubId}/stats`).set(auth(who));
  const addEvent = async (clubId: string, who: string, overrides: Record<string, unknown> = {}, days = 5) =>
    (await request(ctx.app).post(`/api/manage/clubs/${clubId}/events`).set(auth(who)).send(eventIn(days, overrides)))
      .body.event as { id: string };
  return { ...ctx, user, robotique, theatre, stats, addEvent };
}

describe('US28 - statistiques du club', () => {
  it('un club sans activité : compteurs à zéro, aucun taux de remplissage', async () => {
    const { robotique, stats } = await withClubs();
    const res = await stats(robotique.id, 'rania');
    expect(res.status).toBe(200);
    expect(res.body.stats).toMatchObject({
      memberCount: 1, // le responsable
      pendingRequests: 0,
      postCount: 0,
      upcomingEventCount: 0,
      eventCount: 0,
      totalRegistrations: 0,
      averageFillRate: null,
      events: [],
    });
    expect(res.body.stats.memberGrowth).toHaveLength(6);
  });

  it('compte membres, demandes en attente, annonces et événements du club', async () => {
    const { app, robotique, memberships, members, user, stats, addEvent } = await withClubs();
    members.addMember(robotique.id, user('nour').id);
    memberships.addRequest(robotique.id, user('lina').id);
    await request(app)
      .post(`/api/manage/clubs/${robotique.id}/posts`)
      .set(auth('rania'))
      .send({ title: 'Bienvenue', content: 'Première annonce' });
    await addEvent(robotique.id, 'rania');
    await addEvent(robotique.id, 'rania', {}, 12);

    const { body } = await stats(robotique.id, 'rania');
    expect(body.stats).toMatchObject({
      memberCount: 2,
      pendingRequests: 1,
      postCount: 1,
      eventCount: 2,
      upcomingEventCount: 2,
    });
  });

  it('taux de remplissage par événement et en moyenne ; les événements annulés sont exclus', async () => {
    const { app, robotique, stats, addEvent } = await withClubs();
    const full = await addEvent(robotique.id, 'rania', { title: 'Complet', capacity: 2 });
    const half = await addEvent(robotique.id, 'rania', { title: 'À moitié', capacity: 4 }, 9);
    const cancelled = await addEvent(robotique.id, 'rania', { title: 'Annulé', capacity: 4 }, 3);
    const reg = (id: string, who: string) => request(app).post(`/api/events/${id}/registration`).set(auth(who));
    await reg(full.id, 'nour');
    await reg(full.id, 'lina');
    await reg(half.id, 'nour');
    await reg(half.id, 'lina');
    await reg(cancelled.id, 'nour');
    await request(app).post(`/api/manage/clubs/${robotique.id}/events/${cancelled.id}/cancel`).set(auth('rania'));

    const { body } = await stats(robotique.id, 'rania');
    expect(body.stats.eventCount).toBe(2);
    expect(body.stats.totalRegistrations).toBe(4);
    expect(body.stats.averageFillRate).toBe(75); // (100 + 50) / 2
    // Les plus récents d'abord.
    expect(body.stats.events.map((e: { title: string; fillRate: number }) => [e.title, e.fillRate])).toEqual([
      ['À moitié', 50],
      ['Complet', 100],
    ]);
  });

  it('données limitées au club géré : 403 pour le responsable d’un autre club, 401 sans connexion', async () => {
    const { app, robotique, theatre, stats, addEvent } = await withClubs();
    await addEvent(theatre.id, 'karim');

    expect((await stats(robotique.id, 'karim')).status).toBe(403);
    expect((await stats(robotique.id, 'nour')).status).toBe(403);
    expect((await request(app).get(`/api/manage/clubs/${robotique.id}/stats`)).status).toBe(401);

    // Les chiffres de la Robotique ne contiennent rien du Théâtre.
    expect((await stats(robotique.id, 'rania')).body.stats.eventCount).toBe(0);
    expect((await stats(theatre.id, 'karim')).body.stats.eventCount).toBe(1);
  });

  it('un administrateur peut consulter les statistiques de n’importe quel club', async () => {
    const { robotique, stats } = await withClubs();
    expect((await stats(robotique.id, 'root')).status).toBe(200);
  });

  it('400 pour un identifiant de club invalide', async () => {
    const { stats } = await withClubs();
    expect((await stats('pas-un-uuid', 'root')).status).toBe(400);
  });
});

describe('US28 - évolution des membres', () => {
  const now = new Date('2026-12-06T10:00:00Z');

  it('lastMonths : six mois, du plus ancien au plus récent, en passant d’une année à l’autre', () => {
    expect(lastMonths(now, 6)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(lastMonths(new Date('2026-02-10T10:00:00Z'), 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });

  it('monthKey : le mois suit l’heure du campus, pas l’UTC', () => {
    // 23h30 UTC le 30 novembre = 00h30 le 1er décembre en Tunisie (UTC+1).
    expect(monthKey('2026-11-30T23:30:00Z')).toBe('2026-12');
    expect(monthKey('2026-11-30T22:30:00Z')).toBe('2026-11');
  });

  it('nouveaux membres par mois et total cumulé, anciens membres compris', () => {
    const joined = ['2026-03-01T10:00:00Z', '2026-09-10T10:00:00Z', '2026-09-20T10:00:00Z', '2026-12-02T10:00:00Z'];
    expect(memberGrowth(joined, now)).toEqual([
      { month: '2026-07', newMembers: 0, totalMembers: 1 },
      { month: '2026-08', newMembers: 0, totalMembers: 1 },
      { month: '2026-09', newMembers: 2, totalMembers: 3 },
      { month: '2026-10', newMembers: 0, totalMembers: 3 },
      { month: '2026-11', newMembers: 0, totalMembers: 3 },
      { month: '2026-12', newMembers: 1, totalMembers: 4 },
    ]);
  });
});
