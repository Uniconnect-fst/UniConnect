import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const eventIn = (days: number, overrides: Record<string, unknown> = {}) => {
  const start = Date.now() + days * DAY;
  return {
    title: `Événement J${days >= 0 ? '+' : ''}${days}`,
    description: '',
    location: 'Amphi A',
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 2 * HOUR).toISOString(),
    registrationDeadline: new Date(start - HOUR).toISOString(),
    capacity: 30,
    ...overrides,
  };
};

/** « root » est admin ; « rania » responsable de Robotique ; « sami » membre ; « nour » sans club. */
async function withClubs() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'sami', 'nour', 'ines']) {
    await request(ctx.app).get('/api/me').set(auth(id));
  }
  const user = (id: string) => ctx.users.users.find((u) => u.clerkId === id)!;
  const createClub = async (name: string, category: string, responsable: string) =>
    (
      await request(ctx.app)
        .post('/api/admin/clubs')
        .set(auth('root'))
        .send({ name, category, description: `Le ${name}`, responsableId: user(responsable).id })
    ).body.club as { id: string; slug: string };
  const robotique = await createClub('Club Robotique', 'tech', 'rania');
  const theatre = await createClub('Théâtre Étudiant', 'arts', 'ines');
  ctx.members.addMember(robotique.id, user('sami').id);
  return { ...ctx, user, robotique, theatre };
}

const names = (res: request.Response) => res.body.clubs.map((c: { name: string }) => c.name);

describe('US03 - annuaire des clubs', () => {
  it('un visiteur voit les clubs actifs avec catégorie et nombre de membres, triés par nom', async () => {
    const { app } = await withClubs();
    const res = await request(app).get('/api/clubs');
    expect(res.status).toBe(200);
    expect(names(res)).toEqual(['Club Robotique', 'Théâtre Étudiant']);
    expect(res.body.clubs[0]).toMatchObject({ slug: 'club-robotique', category: 'tech', memberCount: 2, logoUrl: null });
    expect(res.body.clubs[1]).toMatchObject({ category: 'arts', memberCount: 1 });
  });

  it('recherche par nom insensible aux accents et à la casse', async () => {
    const { app } = await withClubs();
    expect(names(await request(app).get('/api/clubs?q=theatre'))).toEqual(['Théâtre Étudiant']);
    expect(names(await request(app).get('/api/clubs?q=ETUDIANT'))).toEqual(['Théâtre Étudiant']);
    expect(names(await request(app).get('/api/clubs?q=robot'))).toEqual(['Club Robotique']);
    expect(names(await request(app).get('/api/clubs?q=zzz'))).toEqual([]);
  });

  it('filtre par catégorie, combinable avec la recherche', async () => {
    const { app } = await withClubs();
    expect(names(await request(app).get('/api/clubs?category=tech'))).toEqual(['Club Robotique']);
    expect(names(await request(app).get('/api/clubs?category=arts&q=robot'))).toEqual([]);
    expect((await request(app).get('/api/clubs?category=inconnue')).status).toBe(400);
  });

  it('un étudiant connecté voit le statut de sa demande sur chaque club ; un visiteur n’en voit pas', async () => {
    const { app, robotique, theatre } = await withClubs();
    await request(app).post(`/api/clubs/${theatre.id}/membership`).set(auth('nour')).send({});

    const byName = (res: request.Response) =>
      Object.fromEntries(res.body.clubs.map((c: { name: string; membershipStatus?: string | null }) => [c.name, c.membershipStatus]));
    expect(byName(await request(app).get('/api/clubs').set(auth('nour')))).toEqual({
      'Club Robotique': null,
      'Théâtre Étudiant': 'en_attente',
    });
    expect(byName(await request(app).get('/api/clubs').set(auth('sami')))['Club Robotique']).toBe('accepte');
    expect(byName(await request(app).get('/api/clubs'))).toEqual({
      'Club Robotique': undefined,
      'Théâtre Étudiant': undefined,
    });
    expect(robotique.id).toBeTruthy();
  });

  it('un club désactivé disparaît de l’annuaire, sauf pour un administrateur', async () => {
    const { app, clubs, robotique } = await withClubs();
    clubs.clubs.find((c) => c.id === robotique.id)!.isActive = false;
    expect(names(await request(app).get('/api/clubs'))).toEqual(['Théâtre Étudiant']);
    expect(names(await request(app).get('/api/clubs').set(auth('sami')))).toEqual(['Théâtre Étudiant']);
    expect(names(await request(app).get('/api/clubs').set(auth('root')))).toHaveLength(2);
  });
});

describe('US04 - page d’un club', () => {
  it('accessible par son adresse lisible : description, responsables, annonces et événements', async () => {
    const { app, robotique } = await withClubs();
    await request(app)
      .post(`/api/manage/clubs/${robotique.id}/posts`)
      .set(auth('rania'))
      .send({ title: 'Bienvenue', content: 'Première réunion jeudi.', visibility: 'public' });
    await request(app).post(`/api/manage/clubs/${robotique.id}/events`).set(auth('rania')).send(eventIn(3));
    await request(app).post(`/api/manage/clubs/${robotique.id}/events`).set(auth('rania')).send(eventIn(-3));

    const res = await request(app).get('/api/clubs/by-slug/club-robotique');
    expect(res.status).toBe(200);
    expect(res.body.club).toMatchObject({ name: 'Club Robotique', description: 'Le Club Robotique', memberCount: 2 });
    expect(res.body.responsables).toEqual([expect.objectContaining({ firstName: 'rania' })]);
    expect(res.body.posts.map((p: { title: string }) => p.title)).toEqual(['Bienvenue']);
    expect(res.body.events.map((e: { title: string }) => e.title)).toEqual(['Événement J+3']);
    expect(res.body.membership).toBeNull();
  });

  it('404 pour une adresse inconnue ou invalide', async () => {
    const { app } = await withClubs();
    expect((await request(app).get('/api/clubs/by-slug/club-inconnu')).status).toBe(404);
    expect((await request(app).get('/api/clubs/by-slug/Pas%20Un%20Slug')).status).toBe(404);
  });

  it('club désactivé : page introuvable, sauf pour l’administrateur', async () => {
    const { app, clubs, robotique } = await withClubs();
    clubs.clubs.find((c) => c.id === robotique.id)!.isActive = false;
    expect((await request(app).get('/api/clubs/by-slug/club-robotique')).status).toBe(404);
    expect((await request(app).get('/api/clubs/by-slug/club-robotique').set(auth('sami'))).status).toBe(404);
    expect((await request(app).get('/api/clubs/by-slug/club-robotique').set(auth('root'))).status).toBe(200);
  });

  it('US16 : annonces et événements « membres » réservés aux membres et aux administrateurs', async () => {
    const { app, robotique } = await withClubs();
    await request(app)
      .post(`/api/manage/clubs/${robotique.id}/posts`)
      .set(auth('rania'))
      .send({ title: 'Interne', content: 'Budget.', visibility: 'membres' });
    await request(app)
      .post(`/api/manage/clubs/${robotique.id}/events`)
      .set(auth('rania'))
      .send(eventIn(4, { visibility: 'membres' }));

    for (const who of [null, 'nour']) {
      const req = request(app).get('/api/clubs/by-slug/club-robotique');
      const res = who ? await req.set(auth(who)) : await req;
      expect(res.body.posts).toEqual([]);
      expect(res.body.events).toEqual([]);
    }
    for (const who of ['sami', 'rania', 'root']) {
      const res = await request(app).get('/api/clubs/by-slug/club-robotique').set(auth(who));
      expect(res.body.posts).toHaveLength(1);
      expect(res.body.events).toHaveLength(1);
    }
  });

  it('indique l’adhésion de l’utilisateur connecté', async () => {
    const { app } = await withClubs();
    const member = await request(app).get('/api/clubs/by-slug/club-robotique').set(auth('sami'));
    expect(member.body.membership).toMatchObject({ status: 'accepte', role: 'membre' });
    const other = await request(app).get('/api/clubs/by-slug/club-robotique').set(auth('nour'));
    expect(other.body.membership).toBeNull();
  });
});

describe('US06 - page d’accueil', () => {
  it('clubs ayant le plus de membres d’abord, et prochains événements publics', async () => {
    const { app, robotique, theatre, clubs } = await withClubs();
    await request(app).post(`/api/manage/clubs/${robotique.id}/events`).set(auth('rania')).send(eventIn(5));
    await request(app).post(`/api/manage/clubs/${theatre.id}/events`).set(auth('ines')).send(eventIn(2));
    await request(app)
      .post(`/api/manage/clubs/${robotique.id}/events`)
      .set(auth('rania'))
      .send(eventIn(1, { title: 'Interne', visibility: 'membres' }));

    const res = await request(app).get('/api/home');
    expect(res.status).toBe(200);
    expect(res.body.featuredClubs.map((c: { name: string }) => c.name)).toEqual(['Club Robotique', 'Théâtre Étudiant']);
    expect(res.body.upcomingEvents.map((e: { title: string }) => e.title)).toEqual(['Événement J+2', 'Événement J+5']);

    clubs.clubs.find((c) => c.id === robotique.id)!.isActive = false;
    const after = await request(app).get('/api/home');
    expect(after.body.featuredClubs.map((c: { name: string }) => c.name)).toEqual(['Théâtre Étudiant']);
    expect(after.body.upcomingEvents.map((e: { title: string }) => e.title)).toEqual(['Événement J+2']);
  });
});

describe('US07 - demande d’adhésion', () => {
  it('un étudiant demande à rejoindre un club, avec un message facultatif, statut « en attente »', async () => {
    const { app, robotique } = await withClubs();
    const res = await request(app)
      .post(`/api/clubs/${robotique.id}/membership`)
      .set(auth('nour'))
      .send({ message: '  Passionnée de robots  ' });
    expect(res.status).toBe(201);
    expect(res.body.membership).toMatchObject({ status: 'en_attente', role: 'membre', message: 'Passionnée de robots' });

    const pending = await request(app).get(`/api/manage/clubs/${robotique.id}/requests`).set(auth('rania'));
    expect(pending.body.requests).toHaveLength(1);
    expect(pending.body.requests[0].message).toBe('Passionnée de robots');
  });

  it('une seule demande par club ; déjà membre : refus', async () => {
    const { app, robotique } = await withClubs();
    await request(app).post(`/api/clubs/${robotique.id}/membership`).set(auth('nour')).send({});
    const again = await request(app).post(`/api/clubs/${robotique.id}/membership`).set(auth('nour')).send({});
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('REQUEST_PENDING');
    const member = await request(app).post(`/api/clubs/${robotique.id}/membership`).set(auth('sami')).send({});
    expect(member.body.error.code).toBe('ALREADY_MEMBER');
  });

  it('annulation possible tant que la demande est en attente', async () => {
    const { app, robotique, store } = await withClubs();
    await request(app).post(`/api/clubs/${robotique.id}/membership`).set(auth('nour')).send({});
    const res = await request(app).delete(`/api/clubs/${robotique.id}/membership`).set(auth('nour'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ result: 'cancelled' });
    expect(store.rows.filter((r) => r.status === 'en_attente')).toHaveLength(0);
    expect((await request(app).delete(`/api/clubs/${robotique.id}/membership`).set(auth('nour'))).status).toBe(404);
  });

  it('une demande refusée ne s’annule plus, mais peut être renvoyée', async () => {
    const { app, robotique } = await withClubs();
    const created = await request(app).post(`/api/clubs/${robotique.id}/membership`).set(auth('nour')).send({});
    await request(app)
      .post(`/api/manage/clubs/${robotique.id}/requests/${created.body.membership.id}/decision`)
      .set(auth('rania'))
      .send({ decision: 'refuse' });
    const cancel = await request(app).delete(`/api/clubs/${robotique.id}/membership`).set(auth('nour'));
    expect(cancel.body.error.code).toBe('REQUEST_REFUSED');
    const retry = await request(app)
      .post(`/api/clubs/${robotique.id}/membership`)
      .set(auth('nour'))
      .send({ message: 'Deuxième essai' });
    expect(retry.status).toBe(201);
    expect(retry.body.membership).toMatchObject({ status: 'en_attente', message: 'Deuxième essai', decidedAt: null });
  });

  it('un membre peut quitter le club ; le dernier responsable ne le peut pas', async () => {
    const { app, robotique } = await withClubs();
    const left = await request(app).delete(`/api/clubs/${robotique.id}/membership`).set(auth('sami'));
    expect(left.body).toEqual({ result: 'left' });
    expect((await request(app).get('/api/clubs/by-slug/club-robotique')).body.club.memberCount).toBe(1);

    const last = await request(app).delete(`/api/clubs/${robotique.id}/membership`).set(auth('rania'));
    expect(last.status).toBe(409);
    expect(last.body.error.code).toBe('LAST_RESPONSABLE');
  });

  it('réservé au rôle étudiant, connecté ; club inconnu ou désactivé : 404', async () => {
    const { app, robotique, clubs } = await withClubs();
    expect((await request(app).post(`/api/clubs/${robotique.id}/membership`).send({})).status).toBe(401);
    expect((await request(app).post(`/api/clubs/${robotique.id}/membership`).set(auth('root')).send({})).status).toBe(403);
    expect((await request(app).delete(`/api/clubs/${robotique.id}/membership`).set(auth('root'))).status).toBe(403);
    expect(
      (await request(app).post(`/api/clubs/${crypto.randomUUID()}/membership`).set(auth('nour')).send({})).status,
    ).toBe(404);
    expect((await request(app).post('/api/clubs/pas-un-uuid/membership').set(auth('nour')).send({})).status).toBe(400);
    clubs.clubs.find((c) => c.id === robotique.id)!.isActive = false;
    expect((await request(app).post(`/api/clubs/${robotique.id}/membership`).set(auth('nour')).send({})).status).toBe(404);
  });

  it('message trop long : 400', async () => {
    const { app, robotique } = await withClubs();
    const res = await request(app)
      .post(`/api/clubs/${robotique.id}/membership`)
      .set(auth('nour'))
      .send({ message: 'x'.repeat(501) });
    expect(res.status).toBe(400);
  });
});

describe('US13 - Mon espace', () => {
  it('trois sections : mes clubs, mes demandes avec statut, mes événements à venir', async () => {
    const { app, robotique, theatre } = await withClubs();
    await request(app).post(`/api/clubs/${theatre.id}/membership`).set(auth('sami')).send({ message: 'Bonjour' });
    const soon = (
      await request(app).post(`/api/manage/clubs/${robotique.id}/events`).set(auth('rania')).send(eventIn(6))
    ).body.event;
    const sooner = (
      await request(app).post(`/api/manage/clubs/${theatre.id}/events`).set(auth('ines')).send(eventIn(2))
    ).body.event;
    await request(app).post(`/api/events/${soon.id}/registration`).set(auth('sami'));
    await request(app).post(`/api/events/${sooner.id}/registration`).set(auth('sami'));

    const res = await request(app).get('/api/me/space').set(auth('sami'));
    expect(res.status).toBe(200);
    expect(res.body.clubs.map((m: { club: { slug: string } }) => m.club.slug)).toEqual(['club-robotique']);
    expect(res.body.requests).toEqual([
      expect.objectContaining({ status: 'en_attente', message: 'Bonjour', club: expect.objectContaining({ slug: 'theatre-etudiant' }) }),
    ]);
    expect(res.body.events.map((e: { id: string }) => e.id)).toEqual([sooner.id, soon.id]);
    expect(res.body.events[0].club).toMatchObject({ slug: 'theatre-etudiant' });
  });

  it('charge les événements en une seule requête, quel que soit le nombre d’inscriptions', async () => {
    const { app, robotique, events } = await withClubs();
    for (let i = 1; i <= 5; i += 1) {
      const event = (
        await request(app).post(`/api/manage/clubs/${robotique.id}/events`).set(auth('rania')).send(eventIn(i + 1))
      ).body.event;
      await request(app).post(`/api/events/${event.id}/registration`).set(auth('sami'));
    }
    events.findManyCalls = 0;

    const res = await request(app).get('/api/me/space').set(auth('sami'));
    expect(res.body.events).toHaveLength(5);
    expect(events.findManyCalls).toBe(1);
  });

  it('une demande refusée reste affichée avec son statut', async () => {
    const { app, theatre } = await withClubs();
    const created = await request(app).post(`/api/clubs/${theatre.id}/membership`).set(auth('nour')).send({});
    await request(app)
      .post(`/api/manage/clubs/${theatre.id}/requests/${created.body.membership.id}/decision`)
      .set(auth('ines'))
      .send({ decision: 'refuse' });
    const res = await request(app).get('/api/me/space').set(auth('nour'));
    expect(res.body.clubs).toEqual([]);
    expect(res.body.requests).toEqual([expect.objectContaining({ status: 'refuse' })]);
  });

  it('une demande acceptée fait passer le club dans « mes clubs »', async () => {
    const { app, theatre } = await withClubs();
    const created = await request(app).post(`/api/clubs/${theatre.id}/membership`).set(auth('nour')).send({});
    await request(app)
      .post(`/api/manage/clubs/${theatre.id}/requests/${created.body.membership.id}/decision`)
      .set(auth('ines'))
      .send({ decision: 'accepte' });
    const res = await request(app).get('/api/me/space').set(auth('nour'));
    expect(res.body.requests).toEqual([]);
    expect(res.body.clubs).toEqual([expect.objectContaining({ status: 'accepte', role: 'membre' })]);
  });

  it('réservé aux étudiants connectés', async () => {
    const { app } = await withClubs();
    expect((await request(app).get('/api/me/space')).status).toBe(401);
    expect((await request(app).get('/api/me/space').set(auth('root'))).status).toBe(403);
  });
});