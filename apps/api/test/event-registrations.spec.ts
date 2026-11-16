import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

/** Admin « root », responsable « rania » du Club Robotique, responsable « omar » du Club Théâtre, étudiants inscrits. */
async function withEvent() {
  const ctx = setup(
    {
      sami: { firstName: 'Sami', lastName: 'Zouari' },
      lina: { firstName: 'Lina', lastName: 'Ben Ali' },
      emna: { firstName: 'Émilie', lastName: 'Ben Ali' },
    },
    ['root@fst.utm.tn'],
  );
  for (const id of ['root', 'rania', 'omar', 'sami', 'lina', 'emna']) {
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
  const event = (
    await request(ctx.app)
      .post(`/api/manage/clubs/${robotique.id}/events`)
      .set(auth('rania'))
      .send({
        title: 'Atelier Arduino',
        description: 'Initiation pour débutants.',
        location: 'Salle B12',
        startsAt: '2026-12-01T17:00:00Z',
        endsAt: '2026-12-01T19:00:00Z',
        registrationDeadline: '2026-11-30T22:00:00Z',
        capacity: 30,
      })
  ).body.event as { id: string };
  for (const id of ['sami', 'lina', 'emna']) ctx.registrations.add(event.id, user(id));
  const url = (clubId = robotique.id, eventId = event.id) =>
    `/api/manage/clubs/${clubId}/events/${eventId}/registrations`;
  return { ...ctx, user, robotique, theatre, event, url };
}

describe('US14 - liste des inscrits à un événement', () => {
  it('nom et e-mail des inscrits (ordre alphabétique), nombre total / capacité', async () => {
    const { app, url } = await withEvent();
    const res = await request(app).get(url()).set(auth('rania'));
    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ title: 'Atelier Arduino', capacity: 30, registeredCount: 3 });
    expect(res.body.registrations.map((r: { student: object }) => r.student)).toEqual([
      expect.objectContaining({ firstName: 'Émilie', lastName: 'Ben Ali', email: 'emna@fst.utm.tn' }),
      expect.objectContaining({ firstName: 'Lina', lastName: 'Ben Ali', email: 'lina@fst.utm.tn' }),
      expect.objectContaining({ firstName: 'Sami', lastName: 'Zouari', email: 'sami@fst.utm.tn' }),
    ]);
    expect(res.body.registrations[0].registeredAt).toEqual(expect.any(String));
  });

  it('aucun inscrit : liste vide, 0 / capacité', async () => {
    const { app, robotique, url } = await withEvent();
    const other = await request(app)
      .post(`/api/manage/clubs/${robotique.id}/events`)
      .set(auth('rania'))
      .send({
        title: 'Hackathon',
        description: 'Une journée pour construire un robot.',
        location: 'Amphi A',
        startsAt: '2026-12-20T08:00:00Z',
        endsAt: '2026-12-20T18:00:00Z',
        registrationDeadline: '2026-12-19T22:00:00Z',
        capacity: 50,
      });
    const res = await request(app).get(url(robotique.id, other.body.event.id)).set(auth('rania'));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ event: { capacity: 50, registeredCount: 0 }, registrations: [] });
  });

  it('réservée aux responsables du club organisateur : étudiant inscrit et responsable d’un autre club refusés (403)', async () => {
    const { app, url } = await withEvent();
    for (const id of ['sami', 'omar']) {
      expect((await request(app).get(url()).set(auth(id))).status).toBe(403);
    }
    expect((await request(app).get(url())).status).toBe(401);
  });

  it('un administrateur peut aussi la consulter', async () => {
    const { app, url } = await withEvent();
    const res = await request(app).get(url()).set(auth('root'));
    expect(res.status).toBe(200);
    expect(res.body.registrations).toHaveLength(3);
  });

  it('événement d’un autre club, inexistant ou identifiant invalide : 404 / 400', async () => {
    const { app, theatre, event, url } = await withEvent();
    // Omar gère le Club Théâtre mais l'événement appartient au Club Robotique.
    expect((await request(app).get(url(theatre.id, event.id)).set(auth('omar'))).status).toBe(404);
    expect((await request(app).get(url(undefined, crypto.randomUUID())).set(auth('rania'))).status).toBe(404);
    expect((await request(app).get(url(undefined, 'abc')).set(auth('rania'))).status).toBe(400);
  });

  it('US22 : événement masqué par l’administration, visible seulement par un administrateur', async () => {
    const { app, events, event, url } = await withEvent();
    events.hide(event.id);
    expect((await request(app).get(url()).set(auth('rania'))).status).toBe(404);
    expect((await request(app).get(url()).set(auth('root'))).status).toBe(200);
  });

  it('un événement annulé garde sa liste d’inscrits', async () => {
    const { app, robotique, event, url } = await withEvent();
    await request(app).post(`/api/manage/clubs/${robotique.id}/events/${event.id}/cancel`).set(auth('rania'));
    const res = await request(app).get(url()).set(auth('rania'));
    expect(res.status).toBe(200);
    expect(res.body.event.status).toBe('annule');
    expect(res.body.registrations).toHaveLength(3);
  });
});
