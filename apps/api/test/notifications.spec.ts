import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });
const DAY = 86_400_000;

const eventIn = (days: number, over: Record<string, unknown> = {}) => {
  const start = Date.now() + days * DAY;
  return {
    title: `Soirée J${days}`,
    description: '',
    location: 'Amphi A',
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 3_600_000).toISOString(),
    registrationDeadline: new Date(start - 3_600_000).toISOString(),
    capacity: 20,
    ...over,
  };
};

/** « root » admin, « rania » responsable du Club Robotique, « sami » membre, « nour » sans club. */
async function withClub() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'sami', 'nour']) await request(ctx.app).get('/api/me').set(auth(id));
  const user = (id: string) => ctx.users.users.find((u) => u.clerkId === id)!;
  const club = (
    await request(ctx.app)
      .post('/api/admin/clubs')
      .set(auth('root'))
      .send({ name: 'Club Robotique', category: 'tech', responsableId: user('rania').id })
  ).body.club as { id: string; slug: string };
  ctx.members.addMember(club.id, user('sami').id);
  return { ...ctx, user, club };
}

type Note = { kind: string; title: string; link: string };
const kinds = (res: request.Response) => res.body.notifications.map((n: Note) => n.kind);
/** Seules les notifications d'événements (l'adhésion de « sami » en génère aussi une). */
const eventNotes = (res: request.Response): Note[] => res.body.notifications.filter((n: Note) => n.kind === 'event_published');

describe('US25 - notifications dans l’application', () => {
  it('l’acceptation d’une demande d’adhésion notifie l’étudiant, avec un lien vers le club', async () => {
    const { app, club } = await withClub();
    const created = await request(app).post(`/api/clubs/${club.id}/membership`).set(auth('nour')).send({});
    expect((await request(app).get('/api/me/notifications').set(auth('nour'))).body.notifications).toEqual([]);

    await request(app)
      .post(`/api/manage/clubs/${club.id}/requests/${created.body.membership.id}/decision`)
      .set(auth('rania'))
      .send({ decision: 'accepte' });
    const res = await request(app).get('/api/me/notifications').set(auth('nour'));
    expect(res.status).toBe(200);
    expect(res.body.notifications).toEqual([
      expect.objectContaining({ kind: 'membership_accepted', title: expect.stringContaining('Club Robotique'), link: `/clubs/${club.slug}` }),
    ]);
  });

  it('le refus d’une demande notifie aussi l’étudiant', async () => {
    const { app, club } = await withClub();
    const created = await request(app).post(`/api/clubs/${club.id}/membership`).set(auth('nour')).send({});
    await request(app)
      .post(`/api/manage/clubs/${club.id}/requests/${created.body.membership.id}/decision`)
      .set(auth('rania'))
      .send({ decision: 'refuse' });
    expect(kinds(await request(app).get('/api/me/notifications').set(auth('nour')))).toEqual(['membership_refused']);
  });

  it('la désignation comme responsable notifie le nouveau responsable', async () => {
    const { app } = await withClub();
    const res = await request(app).get('/api/me/notifications').set(auth('rania'));
    expect(res.body.notifications).toEqual([
      expect.objectContaining({ kind: 'responsable_designated', link: '/gerer-mon-club' }),
    ]);
  });

  it('un nouvel événement du club notifie ses membres, pas les autres ni le responsable qui l’a créé', async () => {
    const { app, club } = await withClub();
    const created = await request(app).post(`/api/manage/clubs/${club.id}/events`).set(auth('rania')).send(eventIn(4));
    const sami = await request(app).get('/api/me/notifications').set(auth('sami'));
    expect(eventNotes(sami)).toEqual([
      expect.objectContaining({
        kind: 'event_published',
        title: 'Nouvel événement : Soirée J4',
        link: `/evenements/${created.body.event.id}`,
      }),
    ]);
    expect((await request(app).get('/api/me/notifications').set(auth('nour'))).body.notifications).toEqual([]);
    expect(kinds(await request(app).get('/api/me/notifications').set(auth('rania')))).toEqual(['responsable_designated']);
  });

  it('un événement annulé, passé ou masqué n’est pas notifié', async () => {
    const { app, club, events } = await withClub();
    const make = async (days: number) =>
      (await request(app).post(`/api/manage/clubs/${club.id}/events`).set(auth('rania')).send(eventIn(days))).body.event as { id: string };
    const toCancel = await make(3);
    await request(app).post(`/api/manage/clubs/${club.id}/events/${toCancel.id}/cancel`).set(auth('rania'));
    const hidden = await make(5);
    events.hide(hidden.id);
    const past = await make(6);
    events.events.find((e) => e.id === past.id)!.startsAt = new Date(Date.now() - DAY).toISOString();
    expect(eventNotes(await request(app).get('/api/me/notifications').set(auth('sami')))).toEqual([]);
  });

  it('les plus récentes d’abord', async () => {
    const { app, club } = await withClub();
    await request(app).post(`/api/manage/clubs/${club.id}/events`).set(auth('rania')).send(eventIn(3));
    await request(app).post(`/api/manage/clubs/${club.id}/events`).set(auth('rania')).send(eventIn(4, { title: 'Soirée plus tardive' }));
    const titles = eventNotes(await request(app).get('/api/me/notifications').set(auth('sami'))).map((n) => n.title);
    expect(titles).toEqual(['Nouvel événement : Soirée plus tardive', 'Nouvel événement : Soirée J3']);
  });

  it('un club désactivé ne notifie plus ; connexion obligatoire', async () => {
    const { app, club } = await withClub();
    await request(app).post(`/api/manage/clubs/${club.id}/events`).set(auth('rania')).send(eventIn(3));
    await request(app).patch(`/api/admin/clubs/${club.id}/status`).set(auth('root')).send({ isActive: false });
    expect((await request(app).get('/api/me/notifications').set(auth('sami'))).body.notifications).toEqual([]);
    expect((await request(app).get('/api/me/notifications')).status).toBe(401);
  });
});
