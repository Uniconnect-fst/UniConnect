import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

/** Admin « root », responsable « rania » du Club Robotique, étudiant « sami », responsable « omar » d'un autre club. */
async function withClubs() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'sami', 'omar']) {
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
  const createEvent = async (overrides: Record<string, unknown> = {}) =>
    (await request(ctx.app).post(eventsUrl(robotique.id)).set(auth('rania')).send({ ...atelier, ...overrides })).body
      .event as { id: string };
  return { ...ctx, user, robotique, theatre, createEvent };
}

const eventsUrl = (clubId: string) => `/api/manage/clubs/${clubId}/events`;
const atelier = {
  title: 'Atelier Arduino',
  description: 'Initiation pour débutants.',
  location: 'Salle B12',
  startsAt: '2026-12-01T17:00:00Z',
  endsAt: '2026-12-01T19:00:00Z',
  registrationDeadline: '2026-11-30T22:00:00Z',
  capacity: 30,
};

describe('US11 - créer un événement', () => {
  it('date, lieu, capacité et date limite ; statut « planifié », aucun inscrit', async () => {
    const { app, robotique } = await withClubs();
    const res = await request(app).post(eventsUrl(robotique.id)).set(auth('rania')).send(atelier);
    expect(res.status).toBe(201);
    expect(res.body.event).toMatchObject({
      ...atelier,
      clubId: robotique.id,
      status: 'planifie',
      visibility: 'public',
      registeredCount: 0,
    });
  });

  it('apparaît dans la liste du club, du plus proche au plus lointain', async () => {
    const { app, robotique, createEvent } = await withClubs();
    await createEvent({ title: 'Hackathon', startsAt: '2026-12-20T08:00:00Z', endsAt: '2026-12-20T18:00:00Z' });
    await createEvent();
    const res = await request(app).get(eventsUrl(robotique.id)).set(auth('rania'));
    expect(res.status).toBe(200);
    expect(res.body.events.map((e: { title: string }) => e.title)).toEqual(['Atelier Arduino', 'Hackathon']);
  });

  it('refuse : fin avant le début, date limite après le début, capacité inférieure à 1 (400)', async () => {
    const { app, robotique } = await withClubs();
    const invalid = [
      { endsAt: '2026-12-01T16:00:00Z' },
      { registrationDeadline: '2026-12-01T18:00:00Z' },
      { capacity: 0 },
      { title: 'ab' },
    ];
    for (const overrides of invalid) {
      const res = await request(app)
        .post(eventsUrl(robotique.id))
        .set(auth('rania'))
        .send({ ...atelier, ...overrides });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION');
    }
  });
});

describe('US11 - modifier un événement', () => {
  it('le responsable modifie les informations', async () => {
    const { app, robotique, createEvent } = await withClubs();
    const created = await createEvent();
    const res = await request(app)
      .put(`${eventsUrl(robotique.id)}/${created.id}`)
      .set(auth('rania'))
      .send({ ...atelier, location: 'Amphi A', capacity: 50 });
    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ id: created.id, location: 'Amphi A', capacity: 50 });
  });

  it("la capacité ne peut pas être réduite sous le nombre d'inscrits (409)", async () => {
    const { app, robotique, events, createEvent } = await withClubs();
    const created = await createEvent();
    events.setRegisteredCount(created.id, 12);
    const url = `${eventsUrl(robotique.id)}/${created.id}`;

    const tooLow = await request(app).put(url).set(auth('rania')).send({ ...atelier, capacity: 11 });
    expect(tooLow.status).toBe(409);
    expect(tooLow.body.error.code).toBe('CAPACITY_BELOW_REGISTRATIONS');

    const exact = await request(app).put(url).set(auth('rania')).send({ ...atelier, capacity: 12 });
    expect(exact.status).toBe(200);
    expect(exact.body.event).toMatchObject({ capacity: 12, registeredCount: 12 });
  });

  it('404 pour un événement inconnu ou d’un autre club', async () => {
    const { app, robotique, theatre, createEvent } = await withClubs();
    const created = await createEvent();
    const unknown = await request(app)
      .put(`${eventsUrl(robotique.id)}/${crypto.randomUUID()}`)
      .set(auth('rania'))
      .send(atelier);
    expect(unknown.status).toBe(404);
    // Omar gère le Théâtre : il ne peut pas atteindre l'événement du Club Robotique via son propre club.
    const viaOtherClub = await request(app).put(`${eventsUrl(theatre.id)}/${created.id}`).set(auth('omar')).send(atelier);
    expect(viaOtherClub.status).toBe(404);
  });
});

describe('US11 - annuler un événement', () => {
  it('reste visible dans la liste avec le statut « annulé »', async () => {
    const { app, robotique, createEvent } = await withClubs();
    const created = await createEvent();
    const res = await request(app).post(`${eventsUrl(robotique.id)}/${created.id}/cancel`).set(auth('rania'));
    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ id: created.id, status: 'annule' });

    const list = await request(app).get(eventsUrl(robotique.id)).set(auth('rania'));
    expect(list.body.events).toHaveLength(1);
    expect(list.body.events[0].status).toBe('annule');
  });

  it('annuler deux fois ne change rien ; un événement annulé ne se modifie plus (409)', async () => {
    const { app, robotique, createEvent } = await withClubs();
    const created = await createEvent();
    const url = `${eventsUrl(robotique.id)}/${created.id}`;
    await request(app).post(`${url}/cancel`).set(auth('rania'));

    const again = await request(app).post(`${url}/cancel`).set(auth('rania'));
    expect(again.status).toBe(200);
    expect(again.body.event.status).toBe('annule');

    const edit = await request(app).put(url).set(auth('rania')).send(atelier);
    expect(edit.status).toBe(409);
    expect(edit.body.error.code).toBe('EVENT_CANCELLED');
  });
});

describe('US11 - réservé aux responsables du club et aux administrateurs', () => {
  it('403 pour un étudiant et pour le responsable d’un autre club', async () => {
    const { app, robotique, createEvent } = await withClubs();
    const created = await createEvent();
    const url = `${eventsUrl(robotique.id)}/${created.id}`;
    for (const who of ['sami', 'omar']) {
      expect((await request(app).get(eventsUrl(robotique.id)).set(auth(who))).status).toBe(403);
      expect((await request(app).post(eventsUrl(robotique.id)).set(auth(who)).send(atelier)).status).toBe(403);
      expect((await request(app).put(url).set(auth(who)).send(atelier)).status).toBe(403);
      expect((await request(app).post(`${url}/cancel`).set(auth(who))).status).toBe(403);
    }
  });

  it('401 sans connexion', async () => {
    const { app, robotique } = await withClubs();
    expect((await request(app).post(eventsUrl(robotique.id)).send(atelier)).status).toBe(401);
  });

  it('un administrateur peut gérer les événements de n’importe quel club', async () => {
    const { app, robotique } = await withClubs();
    expect((await request(app).post(eventsUrl(robotique.id)).set(auth('root')).send(atelier)).status).toBe(201);
  });

  it('US22 : un événement masqué n’est plus géré que par un administrateur', async () => {
    const { app, robotique, events, createEvent } = await withClubs();
    const created = await createEvent();
    events.hide(created.id);
    const url = `${eventsUrl(robotique.id)}/${created.id}`;

    expect((await request(app).get(eventsUrl(robotique.id)).set(auth('rania'))).body.events).toEqual([]);
    expect((await request(app).put(url).set(auth('rania')).send(atelier)).status).toBe(404);
    expect((await request(app).post(`${url}/cancel`).set(auth('rania'))).status).toBe(404);

    expect((await request(app).get(eventsUrl(robotique.id)).set(auth('root'))).body.events).toHaveLength(1);
    expect((await request(app).put(url).set(auth('root')).send(atelier)).status).toBe(200);
  });
});
