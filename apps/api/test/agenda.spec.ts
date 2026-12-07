import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Événement qui commence dans `days` jours (négatif = déjà passé). */
const eventIn = (days: number, overrides: Record<string, unknown> = {}) => {
  const start = Date.now() + days * DAY;
  return {
    title: `Événement J${days >= 0 ? '+' : ''}${days}`,
    description: 'Ouvert à tous.',
    location: 'Salle B12',
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 2 * HOUR).toISOString(),
    registrationDeadline: new Date(start - DAY).toISOString(),
    capacity: 30,
    ...overrides,
  };
};

/** Club Robotique : responsable « rania », membre « sami » ; « nour » n'est pas membre ; « root » est admin. */
async function withClub() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'sami', 'nour']) {
    await request(ctx.app).get('/api/me').set(auth(id));
  }
  const user = (id: string) => ctx.users.users.find((u) => u.clerkId === id)!;
  const robotique = (
    await request(ctx.app)
      .post('/api/admin/clubs')
      .set(auth('root'))
      .send({ name: 'Club Robotique', category: 'tech', responsableId: user('rania').id })
  ).body.club as { id: string; slug: string };
  ctx.members.addMember(robotique.id, user('sami').id);
  const create = async (days: number, overrides: Record<string, unknown> = {}) =>
    (
      await request(ctx.app)
        .post(`/api/manage/clubs/${robotique.id}/events`)
        .set(auth('rania'))
        .send(eventIn(days, overrides))
    ).body.event as { id: string; title: string };
  return { ...ctx, user, robotique, create };
}

const titles = (res: request.Response) => res.body.events.map((e: { title: string }) => e.title);

describe('US05 - agenda des événements à venir', () => {
  it('un visiteur voit les événements à venir, triés par date, sans les événements passés', async () => {
    const { app, create } = await withClub();
    await create(10);
    await create(3);
    await create(-2);
    const res = await request(app).get('/api/events');
    expect(res.status).toBe(200);
    expect(titles(res)).toEqual(['Événement J+3', 'Événement J+10']);
    expect(res.body).toMatchObject({ page: 1, pageSize: 10, total: 2 });
  });

  it('chaque événement indique son club organisateur, sa capacité et ses inscrits', async () => {
    const { app, robotique, events, create } = await withClub();
    const created = await create(3);
    events.setRegisteredCount(created.id, 12);
    const [event] = (await request(app).get('/api/events')).body.events;
    expect(event).toMatchObject({
      location: 'Salle B12',
      capacity: 30,
      registeredCount: 12,
      club: { id: robotique.id, slug: robotique.slug, name: 'Club Robotique' },
    });
    expect(event.registrationDeadline).toBeTruthy();
  });

  it('paginé par 10', async () => {
    const { app, create } = await withClub();
    for (let day = 1; day <= 12; day++) await create(day);
    const first = await request(app).get('/api/events');
    expect(first.body.events).toHaveLength(10);
    expect(first.body.total).toBe(12);

    const second = await request(app).get('/api/events?page=2');
    expect(titles(second)).toEqual(['Événement J+11', 'Événement J+12']);
    expect(second.body).toMatchObject({ page: 2, total: 12 });

    const beyond = await request(app).get('/api/events?page=5');
    expect(beyond.body).toMatchObject({ events: [], total: 12 });
    expect((await request(app).get('/api/events?page=0')).status).toBe(400);
  });

  it('un événement annulé reste dans l’agenda avec le statut « annulé »', async () => {
    const { app, robotique, create } = await withClub();
    const created = await create(3);
    await request(app).post(`/api/manage/clubs/${robotique.id}/events/${created.id}/cancel`).set(auth('rania'));
    const res = await request(app).get('/api/events');
    expect(res.body.events[0]).toMatchObject({ id: created.id, status: 'annule' });
  });

  it('US16 : un événement « membres » n’apparaît que pour les membres, les responsables et les administrateurs', async () => {
    const { app, create } = await withClub();
    await create(3);
    await create(5, { title: 'Réunion interne', visibility: 'membres' });
    expect(titles(await request(app).get('/api/events'))).toEqual(['Événement J+3']);
    expect(titles(await request(app).get('/api/events').set(auth('nour')))).toEqual(['Événement J+3']);
    for (const who of ['sami', 'rania', 'root']) {
      const res = await request(app).get('/api/events').set(auth(who));
      expect(titles(res)).toEqual(['Événement J+3', 'Réunion interne']);
      expect(res.body.total).toBe(2);
    }
  });

  it('US22 : événement masqué ou club désactivé, visibles des seuls administrateurs', async () => {
    const { app, robotique, clubs, events, create } = await withClub();
    const hidden = await create(3);
    await create(5);
    events.hide(hidden.id);
    expect(titles(await request(app).get('/api/events'))).toEqual(['Événement J+5']);
    expect(titles(await request(app).get('/api/events').set(auth('root')))).toHaveLength(2);

    clubs.clubs.find((c) => c.id === robotique.id)!.isActive = false;
    expect(titles(await request(app).get('/api/events'))).toEqual([]);
    expect(titles(await request(app).get('/api/events').set(auth('root')))).toHaveLength(2);
  });
});

describe('US05 - détail d’un événement', () => {
  it('date, lieu, club organisateur, places et date limite, sans connexion', async () => {
    const { app, robotique, events, create } = await withClub();
    const created = await create(3);
    events.setRegisteredCount(created.id, 28);
    const res = await request(app).get(`/api/events/${created.id}`);
    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({
      id: created.id,
      title: 'Événement J+3',
      location: 'Salle B12',
      capacity: 30,
      registeredCount: 28,
      status: 'planifie',
      club: { id: robotique.id, name: 'Club Robotique' },
    });
    expect(res.body.isRegistered).toBe(false);
    expect(res.body.event.startsAt).toBeTruthy();
    expect(res.body.event.registrationDeadline).toBeTruthy();
  });

  it('un événement passé reste consultable par son adresse', async () => {
    const { app, create } = await withClub();
    const past = await create(-2);
    expect((await request(app).get(`/api/events/${past.id}`)).status).toBe(200);
  });

  it('404 si l’événement n’existe pas, 400 si l’identifiant est invalide', async () => {
    const { app } = await withClub();
    expect((await request(app).get(`/api/events/${crypto.randomUUID()}`)).status).toBe(404);
    expect((await request(app).get('/api/events/pas-un-uuid')).status).toBe(400);
  });

  it('US16 : un événement « membres » est introuvable pour un visiteur ou un non-membre', async () => {
    const { app, create } = await withClub();
    const internal = await create(5, { visibility: 'membres' });
    expect((await request(app).get(`/api/events/${internal.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/events/${internal.id}`).set(auth('nour'))).status).toBe(404);
    for (const who of ['sami', 'rania', 'root']) {
      expect((await request(app).get(`/api/events/${internal.id}`).set(auth(who))).status).toBe(200);
    }
  });

  it('US22 : un événement masqué est introuvable, sauf pour un administrateur', async () => {
    const { app, events, create } = await withClub();
    const created = await create(3);
    events.hide(created.id);
    expect((await request(app).get(`/api/events/${created.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/events/${created.id}`).set(auth('rania'))).status).toBe(404);
    expect((await request(app).get(`/api/events/${created.id}`).set(auth('root'))).status).toBe(200);
  });
});

describe('US29 - filtres de l’agenda', () => {
  /** Club Robotique (tech) et Club Théâtre (arts), avec des événements publics à des dates fixes. */
  async function withTwoClubs() {
    const ctx = await withClub();
    const theatre = (
      await request(ctx.app)
        .post('/api/admin/clubs')
        .set(auth('root'))
        .send({ name: 'Club Théâtre', category: 'arts', responsableId: ctx.user('nour').id })
    ).body.club as { id: string; slug: string };
    const on = (title: string, startsAt: string) => ({
      ...eventIn(1),
      title,
      startsAt,
      endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
      registrationDeadline: startsAt,
      visibility: 'public' as const,
    });
    // 23:30 UTC le 9 = 00:30 le 10 à Tunis.
    await ctx.events.create(ctx.robotique.id, on('Robots 1', '2099-03-05T17:00:00.000Z'));
    await ctx.events.create(ctx.robotique.id, on('Robots 2', '2099-03-09T23:30:00.000Z'));
    await ctx.events.create(theatre.id, on('Pièce', '2099-03-10T18:00:00.000Z'));
    const search = async (query: string) => titles(await request(ctx.app).get(`/api/events?${query}`));
    return { ...ctx, theatre, search };
  }

  it('par club et par catégorie', async () => {
    const { search, theatre } = await withTwoClubs();
    expect(await search(`club=${theatre.slug}`)).toEqual(['Pièce']);
    expect(await search('category=tech')).toEqual(['Robots 1', 'Robots 2']);
    expect(await search('club=inconnu')).toEqual([]);
  });

  it('par période, jours inclus, à l’heure du campus', async () => {
    const { search } = await withTwoClubs();
    expect(await search('from=2099-03-10')).toEqual(['Robots 2', 'Pièce']);
    expect(await search('to=2099-03-09')).toEqual(['Robots 1']);
    expect(await search('from=2099-03-10&to=2099-03-10')).toEqual(['Robots 2', 'Pièce']);
  });

  it('filtres combinés, et total correspondant', async () => {
    const { app, search } = await withTwoClubs();
    expect(await search('category=tech&from=2099-03-06')).toEqual(['Robots 2']);
    expect(await search('club=club-robotique&category=arts')).toEqual([]);
    expect((await request(app).get('/api/events?category=tech')).body.total).toBe(2);
  });

  it('une période passée ne fait pas réapparaître les événements passés', async () => {
    const { events, robotique, search } = await withTwoClubs();
    await events.create(robotique.id, { ...eventIn(-5), visibility: 'public' });
    expect(await search('from=2000-01-01&to=2099-01-01')).toEqual([]);
  });

  it('un filtre ne révèle pas les événements réservés aux membres', async () => {
    const { events, robotique, search } = await withTwoClubs();
    await events.create(robotique.id, { ...eventIn(2), title: 'Interne', visibility: 'membres' });
    expect(await search('club=club-robotique')).not.toContain('Interne');
  });

  it.each(['category=inconnue', 'from=demain', 'to=2099-02-31', 'club=a,b'])('refuse « %s »', async (query) => {
    const { app } = await withClub();
    expect((await request(app).get(`/api/events?${query}`)).status).toBe(400);
  });
});
