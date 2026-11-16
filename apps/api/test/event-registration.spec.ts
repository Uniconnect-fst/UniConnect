import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Événement qui commence dans `days` jours ; inscriptions closes la veille. */
const eventIn = (days: number, overrides: Record<string, unknown> = {}) => {
  const start = Date.now() + days * DAY;
  return {
    title: 'Atelier Arduino',
    location: 'Salle B12',
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 2 * HOUR).toISOString(),
    registrationDeadline: new Date(start - DAY).toISOString(),
    capacity: 30,
    ...overrides,
  };
};

/** Club Robotique : responsable « rania », membre « sami » ; « nour » et « lina » ne sont pas membres ; « root » est admin. */
async function withClub() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'sami', 'nour', 'lina']) {
    await request(ctx.app).get('/api/me').set(auth(id));
  }
  const user = (id: string) => ctx.users.users.find((u) => u.clerkId === id)!;
  const robotique = (
    await request(ctx.app)
      .post('/api/admin/clubs')
      .set(auth('root'))
      .send({ name: 'Club Robotique', category: 'tech', responsableId: user('rania').id })
  ).body.club as { id: string };
  ctx.members.addMember(robotique.id, user('sami').id);
  const manageUrl = `/api/manage/clubs/${robotique.id}/events`;
  const create = async (days = 5, overrides: Record<string, unknown> = {}) =>
    (await request(ctx.app).post(manageUrl).set(auth('rania')).send(eventIn(days, overrides))).body.event as {
      id: string;
    };
  const register = (eventId: string, who: string) =>
    request(ctx.app).post(`/api/events/${eventId}/registration`).set(auth(who));
  const unregister = (eventId: string, who: string) =>
    request(ctx.app).delete(`/api/events/${eventId}/registration`).set(auth(who));
  const detail = (eventId: string, who?: string) => {
    const req = request(ctx.app).get(`/api/events/${eventId}`);
    return who ? req.set(auth(who)) : req;
  };
  return { ...ctx, user, robotique, manageUrl, create, register, unregister, detail };
}

describe('US12 - s’inscrire à un événement', () => {
  it('un étudiant s’inscrit : places restantes mises à jour, inscription visible dans le détail', async () => {
    const { create, register, detail } = await withClub();
    const event = await create();
    const res = await register(event.id, 'nour');
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ isRegistered: true, event: { id: event.id, registeredCount: 1, capacity: 30 } });

    expect((await detail(event.id, 'nour')).body).toMatchObject({ isRegistered: true, event: { registeredCount: 1 } });
    expect((await detail(event.id, 'lina')).body).toMatchObject({ isRegistered: false, event: { registeredCount: 1 } });
    expect((await detail(event.id)).body.isRegistered).toBe(false);
  });

  it('une seule inscription par étudiant (409)', async () => {
    const { create, register, detail } = await withClub();
    const event = await create();
    await register(event.id, 'nour');
    const again = await register(event.id, 'nour');
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_REGISTERED');
    expect((await detail(event.id)).body.event.registeredCount).toBe(1);
  });

  it('refus si l’événement est complet (409)', async () => {
    const { create, register } = await withClub();
    const event = await create(5, { capacity: 1 });
    expect((await register(event.id, 'nour')).status).toBe(201);
    const full = await register(event.id, 'lina');
    expect(full.status).toBe(409);
    expect(full.body.error.code).toBe('EVENT_FULL');
  });

  it('refus si l’événement est annulé (409)', async () => {
    const { app, manageUrl, create, register } = await withClub();
    const event = await create();
    await request(app).post(`${manageUrl}/${event.id}/cancel`).set(auth('rania'));
    const res = await register(event.id, 'nour');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EVENT_CANCELLED');
  });

  it('refus si la date limite d’inscription est passée (409)', async () => {
    const { create, register } = await withClub();
    // Commence dans 12 h : la date limite (la veille) est déjà passée.
    const event = await create(0.5);
    const res = await register(event.id, 'nour');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('REGISTRATION_CLOSED');
  });

  it('404 pour un événement inconnu, 400 pour un identifiant invalide', async () => {
    const { register } = await withClub();
    expect((await register(crypto.randomUUID(), 'nour')).status).toBe(404);
    expect((await register('pas-un-uuid', 'nour')).status).toBe(400);
  });
});

describe('US12 - se désinscrire', () => {
  it('libère la place ; l’étudiant peut ensuite se réinscrire', async () => {
    const { create, register, unregister, detail } = await withClub();
    const event = await create(5, { capacity: 1 });
    await register(event.id, 'nour');

    const res = await unregister(event.id, 'nour');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ isRegistered: false, event: { registeredCount: 0 } });
    expect((await detail(event.id, 'nour')).body.isRegistered).toBe(false);

    expect((await register(event.id, 'lina')).status).toBe(201);
  });

  it('possible après la date limite d’inscription, tant que l’événement n’a pas commencé', async () => {
    const { events, create, register, unregister } = await withClub();
    const event = await create();
    await register(event.id, 'nour');
    // La date limite passe, l'événement commence dans une heure.
    const stored = events.events.find((e) => e.id === event.id)!;
    stored.registrationDeadline = new Date(Date.now() - HOUR).toISOString();
    stored.startsAt = new Date(Date.now() + HOUR).toISOString();
    expect((await unregister(event.id, 'nour')).status).toBe(200);
  });

  it('refusée une fois l’événement commencé (409)', async () => {
    const { events, create, register, unregister, detail } = await withClub();
    const event = await create();
    await register(event.id, 'nour');
    events.events.find((e) => e.id === event.id)!.startsAt = new Date(Date.now() - HOUR).toISOString();
    const res = await unregister(event.id, 'nour');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EVENT_STARTED');
    expect((await detail(event.id, 'nour')).body.isRegistered).toBe(true);
  });

  it('409 si l’étudiant n’est pas inscrit', async () => {
    const { create, unregister } = await withClub();
    const event = await create();
    const res = await unregister(event.id, 'nour');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NOT_REGISTERED');
  });
});

describe('US12 - réservé aux étudiants connectés', () => {
  it('401 sans connexion, 403 pour un administrateur', async () => {
    const { app, create, register, unregister } = await withClub();
    const event = await create();
    expect((await request(app).post(`/api/events/${event.id}/registration`)).status).toBe(401);
    expect((await register(event.id, 'root')).status).toBe(403);
    expect((await unregister(event.id, 'root')).status).toBe(403);
  });

  it('un responsable de club est un étudiant : il peut s’inscrire', async () => {
    const { create, register } = await withClub();
    const event = await create();
    expect((await register(event.id, 'rania')).status).toBe(201);
  });

  it('US16 : un événement « membres » n’accepte que les membres du club', async () => {
    const { create, register } = await withClub();
    const event = await create(5, { visibility: 'membres' });
    expect((await register(event.id, 'nour')).status).toBe(404);
    expect((await register(event.id, 'sami')).status).toBe(201);
  });
});

describe('US11 + US12 - capacité et inscrits', () => {
  it('la capacité ne peut pas descendre sous le nombre réel d’inscrits', async () => {
    const { app, manageUrl, create, register } = await withClub();
    const event = await create();
    await register(event.id, 'nour');
    await register(event.id, 'lina');
    const tooLow = await request(app).put(`${manageUrl}/${event.id}`).set(auth('rania')).send(eventIn(5, { capacity: 1 }));
    expect(tooLow.status).toBe(409);
    expect(tooLow.body.error.code).toBe('CAPACITY_BELOW_REGISTRATIONS');
  });
});
