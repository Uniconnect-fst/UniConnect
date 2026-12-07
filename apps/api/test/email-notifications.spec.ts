import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });
const DAY = 86_400_000;

const eventIn = (days: number) => {
  const start = Date.now() + days * DAY;
  return {
    title: 'Atelier <robots> & capteurs',
    description: '',
    location: 'Centre micro',
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 3_600_000).toISOString(),
    registrationDeadline: new Date(start - 3_600_000).toISOString(),
    capacity: 20,
  };
};

/** « root » admin, « rania » responsable du Club Robotique, « sami » et « lina » membres, « nour » sans club. */
async function withClub() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'sami', 'lina', 'nour']) await request(ctx.app).get('/api/me').set(auth(id));
  const user = (id: string) => ctx.users.users.find((u) => u.clerkId === id)!;
  const club = (
    await request(ctx.app)
      .post('/api/admin/clubs')
      .set(auth('root'))
      .send({
        name: 'Club Robotique',
        category: 'tech',
        responsableId: user('rania').id,
      })
  ).body.club as { id: string; slug: string };
  ctx.members.addMember(club.id, user('sami').id);
  ctx.members.addMember(club.id, user('lina').id);
  return { ...ctx, user, club };
}

async function decide(ctx: Awaited<ReturnType<typeof withClub>>, decision: 'accepte' | 'refuse') {
  const created = await request(ctx.app).post(`/api/clubs/${ctx.club.id}/membership`).set(auth('nour')).send({});
  return request(ctx.app)
    .post(`/api/manage/clubs/${ctx.club.id}/requests/${created.body.membership.id}/decision`)
    .set(auth('rania'))
    .send({ decision });
}

describe('US25 - notifications par e-mail', () => {
  it('l’acceptation d’une demande envoie un e-mail à l’étudiant avec le lien du club', async () => {
    const ctx = await withClub();
    expect((await decide(ctx, 'accepte')).status).toBe(200);
    expect(ctx.outbox).toEqual([
      expect.objectContaining({
        to: 'nour@fst.utm.tn',
        subject: 'Bienvenue au club « Club Robotique »',
        text: expect.stringContaining(`http://localhost:4200/clubs/${ctx.club.slug}`),
      }),
    ]);
  });

  it('le refus d’une demande envoie aussi un e-mail', async () => {
    const ctx = await withClub();
    await decide(ctx, 'refuse');
    expect(ctx.outbox).toHaveLength(1);
    expect(ctx.outbox[0]).toMatchObject({
      to: 'nour@fst.utm.tn',
      subject: 'Votre demande au club « Club Robotique »',
    });
    expect(ctx.outbox[0]!.text).toContain("n'a pas été retenue");
  });

  it('un nouvel événement envoie un e-mail à chaque membre, pas au responsable ni aux autres', async () => {
    const ctx = await withClub();
    const created = await request(ctx.app)
      .post(`/api/manage/clubs/${ctx.club.id}/events`)
      .set(auth('rania'))
      .send(eventIn(4));
    expect(created.status).toBe(201);
    expect(ctx.outbox.map((m) => m.to).sort()).toEqual(['lina@fst.utm.tn', 'sami@fst.utm.tn']);
    const mail = ctx.outbox[0]!;
    expect(mail.subject).toBe('Nouvel événement de « Club Robotique » : Atelier <robots> & capteurs');
    expect(mail.text).toContain(`http://localhost:4200/evenements/${created.body.event.id}`);
    expect(mail.text).toContain('Centre micro');
    // Le titre est échappé dans la version HTML.
    expect(mail.html).toContain('Atelier &lt;robots&gt; &amp; capteurs');
    expect(mail.html).not.toContain('<robots>');
  });

  it('modifier ou annuler un événement n’envoie pas de nouvel e-mail', async () => {
    const ctx = await withClub();
    const created = await request(ctx.app)
      .post(`/api/manage/clubs/${ctx.club.id}/events`)
      .set(auth('rania'))
      .send(eventIn(4));
    ctx.outbox.length = 0;
    const id = created.body.event.id;
    await request(ctx.app)
      .put(`/api/manage/clubs/${ctx.club.id}/events/${id}`)
      .set(auth('rania'))
      .send({ ...eventIn(5), title: 'Autre' });
    await request(ctx.app).post(`/api/manage/clubs/${ctx.club.id}/events/${id}/cancel`).set(auth('rania'));
    expect(ctx.outbox).toEqual([]);
  });

  it('une panne de l’envoi n’empêche pas la décision ni la publication', async () => {
    const ctx = await withClub();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const original = ctx.outbox.push.bind(ctx.outbox);
    ctx.outbox.push = () => {
      throw new Error('SMTP indisponible');
    };
    expect((await decide(ctx, 'accepte')).status).toBe(200);
    expect(
      (await request(ctx.app).post(`/api/manage/clubs/${ctx.club.id}/events`).set(auth('rania')).send(eventIn(4)))
        .status,
    ).toBe(201);
    expect(log).toHaveBeenCalledTimes(2);
    ctx.outbox.push = original;
    log.mockRestore();
  });
});
