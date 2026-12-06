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
    capacity: 1,
    ...overrides,
  };
};

/** Club Robotique : responsable « rania » ; « nour », « lina » et « omar » sont des étudiants ; « root » est admin. */
async function withClub() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'nour', 'lina', 'omar']) {
    await request(ctx.app).get('/api/me').set(auth(id));
  }
  const user = (id: string) => ctx.users.users.find((u) => u.clerkId === id)!;
  const robotique = (
    await request(ctx.app)
      .post('/api/admin/clubs')
      .set(auth('root'))
      .send({ name: 'Club Robotique', category: 'tech', responsableId: user('rania').id })
  ).body.club as { id: string };
  const manageUrl = `/api/manage/clubs/${robotique.id}/events`;
  const create = async (days = 5, overrides: Record<string, unknown> = {}) =>
    (await request(ctx.app).post(manageUrl).set(auth('rania')).send(eventIn(days, overrides))).body.event as {
      id: string;
    };
  const register = (eventId: string, who: string) =>
    request(ctx.app).post(`/api/events/${eventId}/registration`).set(auth(who));
  const unregister = (eventId: string, who: string) =>
    request(ctx.app).delete(`/api/events/${eventId}/registration`).set(auth(who));
  const join = (eventId: string, who: string) =>
    request(ctx.app).post(`/api/events/${eventId}/waitlist`).set(auth(who));
  const leave = (eventId: string, who: string) =>
    request(ctx.app).delete(`/api/events/${eventId}/waitlist`).set(auth(who));
  const detail = (eventId: string, who?: string) => {
    const req = request(ctx.app).get(`/api/events/${eventId}`);
    return who ? req.set(auth(who)) : req;
  };
  return { ...ctx, user, manageUrl, create, register, unregister, join, leave, detail };
}

describe('US27 - rejoindre la liste d’attente', () => {
  it('un étudiant rejoint la liste d’un événement complet et voit son rang', async () => {
    const { create, register, join, detail } = await withClub();
    const event = await create();
    await register(event.id, 'nour');

    const res = await join(event.id, 'lina');
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ isRegistered: false, waitlistPosition: 1, event: { registeredCount: 1 } });

    expect((await join(event.id, 'omar')).body.waitlistPosition).toBe(2);
    expect((await detail(event.id, 'lina')).body.waitlistPosition).toBe(1);
    expect((await detail(event.id, 'nour')).body.waitlistPosition).toBeNull();
    expect((await detail(event.id)).body.waitlistPosition).toBeNull();
  });

  it('refusée tant qu’il reste des places (409) : on s’inscrit directement', async () => {
    const { create, join } = await withClub();
    const event = await create(5, { capacity: 2 });
    const res = await join(event.id, 'nour');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EVENT_NOT_FULL');
  });

  it('refusée si l’étudiant est déjà inscrit ou déjà en attente (409)', async () => {
    const { create, register, join } = await withClub();
    const event = await create();
    await register(event.id, 'nour');
    expect((await join(event.id, 'nour')).body.error.code).toBe('ALREADY_REGISTERED');

    await join(event.id, 'lina');
    const again = await join(event.id, 'lina');
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_ON_WAITLIST');
  });

  it('refusée si l’événement est annulé ou si la date limite est passée (409)', async () => {
    const { app, manageUrl, create, register, join } = await withClub();
    const cancelled = await create();
    await register(cancelled.id, 'nour');
    await request(app).post(`${manageUrl}/${cancelled.id}/cancel`).set(auth('rania'));
    expect((await join(cancelled.id, 'lina')).body.error.code).toBe('EVENT_CANCELLED');

    // Commence dans 12 h : la date limite (la veille) est déjà passée.
    const closed = await create(0.5);
    expect((await join(closed.id, 'lina')).body.error.code).toBe('REGISTRATION_CLOSED');
  });

  it('404 pour un événement inconnu ou « membres » vu par un non-membre ; 400 pour un identifiant invalide', async () => {
    const { create, join } = await withClub();
    expect((await join(crypto.randomUUID(), 'nour')).status).toBe(404);
    expect((await join('pas-un-uuid', 'nour')).status).toBe(400);
    const members = await create(5, { visibility: 'membres' });
    expect((await join(members.id, 'nour')).status).toBe(404);
  });

  it('401 sans connexion, 403 pour un administrateur', async () => {
    const { app, create, join } = await withClub();
    const event = await create();
    expect((await request(app).post(`/api/events/${event.id}/waitlist`)).status).toBe(401);
    expect((await join(event.id, 'root')).status).toBe(403);
  });
});

describe('US27 - promotion automatique', () => {
  it('à chaque désinscription, le premier en attente prend la place libérée', async () => {
    const { create, register, unregister, join, detail } = await withClub();
    const event = await create();
    await register(event.id, 'nour');
    await join(event.id, 'lina');
    await join(event.id, 'omar');

    const res = await unregister(event.id, 'nour');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ isRegistered: false, event: { registeredCount: 1 } });

    // lina (1re) est promue ; omar passe en tête de liste.
    expect((await detail(event.id, 'lina')).body).toMatchObject({ isRegistered: true, waitlistPosition: null });
    expect((await detail(event.id, 'omar')).body).toMatchObject({ isRegistered: false, waitlistPosition: 1 });

    await unregister(event.id, 'lina');
    expect((await detail(event.id, 'omar')).body).toMatchObject({ isRegistered: true, waitlistPosition: null });
  });

  it('un événement avec plusieurs places promeut autant d’étudiants que de places libérées', async () => {
    const { create, register, unregister, join, detail } = await withClub();
    const event = await create(5, { capacity: 2 });
    await register(event.id, 'nour');
    await register(event.id, 'rania');
    await join(event.id, 'lina');
    await join(event.id, 'omar');

    await unregister(event.id, 'nour');
    expect((await detail(event.id, 'lina')).body.isRegistered).toBe(true);
    expect((await detail(event.id, 'omar')).body.waitlistPosition).toBe(1);
  });

  it('personne ne dépasse la capacité : sans liste d’attente, la place libérée reste libre', async () => {
    const { create, register, unregister, detail } = await withClub();
    const event = await create();
    await register(event.id, 'nour');
    await unregister(event.id, 'nour');
    expect((await detail(event.id)).body.event.registeredCount).toBe(0);
  });

  it('quand le responsable augmente la capacité, les étudiants en attente remplissent les nouvelles places', async () => {
    const { app, manageUrl, create, register, join, detail } = await withClub();
    const event = await create();
    await register(event.id, 'nour');
    await join(event.id, 'lina');
    await join(event.id, 'omar');

    const res = await request(app).put(`${manageUrl}/${event.id}`).set(auth('rania')).send(eventIn(5, { capacity: 2 }));
    expect(res.status).toBe(200);
    expect(res.body.event.registeredCount).toBe(2);
    expect((await detail(event.id, 'lina')).body.isRegistered).toBe(true);
    expect((await detail(event.id, 'omar')).body.waitlistPosition).toBe(1);
  });

  it('un étudiant promu n’est plus dans la liste ; il peut ensuite se désinscrire', async () => {
    const { create, register, unregister, join, leave } = await withClub();
    const event = await create();
    await register(event.id, 'nour');
    await join(event.id, 'lina');
    await unregister(event.id, 'nour');
    expect((await leave(event.id, 'lina')).status).toBe(409);
    expect((await unregister(event.id, 'lina')).status).toBe(200);
  });
});

describe('US27 - quitter la liste d’attente', () => {
  it('retire l’étudiant et fait remonter les suivants', async () => {
    const { create, register, join, leave, detail } = await withClub();
    const event = await create();
    await register(event.id, 'nour');
    await join(event.id, 'lina');
    await join(event.id, 'omar');

    const res = await leave(event.id, 'lina');
    expect(res.status).toBe(200);
    expect(res.body.waitlistPosition).toBeNull();
    expect((await detail(event.id, 'omar')).body.waitlistPosition).toBe(1);
  });

  it('409 si l’étudiant n’est pas dans la liste', async () => {
    const { create, register, leave } = await withClub();
    const event = await create();
    await register(event.id, 'nour');
    const res = await leave(event.id, 'lina');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NOT_ON_WAITLIST');
  });
});
