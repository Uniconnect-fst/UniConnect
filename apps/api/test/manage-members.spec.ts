import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

/**
 * Club Robotique : responsable « rania », membres « sami » et « lina », demande en attente de « nour ».
 * « omar » est responsable d'un autre club, « root » est administrateur.
 */
async function withMembers() {
  const ctx = setup(
    { sami: { lastName: 'Ben Ali' }, lina: { lastName: 'Ayari' }, rania: { lastName: 'Zouari' } },
    ['root@fst.utm.tn'],
  );
  for (const id of ['root', 'rania', 'sami', 'lina', 'nour', 'omar']) {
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
  await createClub('Club Théâtre', 'omar');
  const sami = ctx.members.addMember(robotique.id, user('sami').id);
  const lina = ctx.members.addMember(robotique.id, user('lina').id);
  ctx.memberships.addRequest(robotique.id, user('nour').id);
  const raniaRow = ctx.store.rows.find((r) => r.clubId === robotique.id && r.userId === user('rania').id)!;
  return { ...ctx, user, robotique, sami, lina, raniaRow };
}

const membersUrl = (clubId: string) => `/api/manage/clubs/${clubId}/members`;

describe('US09 - liste des membres', () => {
  it('membres acceptés avec leur rôle : responsables d’abord, puis par nom', async () => {
    const { app, robotique } = await withMembers();
    const res = await request(app).get(membersUrl(robotique.id)).set(auth('rania'));
    expect(res.status).toBe(200);
    expect(res.body.members.map((m: { student: { firstName: string }; role: string }) => [m.student.firstName, m.role])).toEqual([
      ['rania', 'responsable'],
      ['lina', 'membre'],
      ['sami', 'membre'],
    ]);
    // La demande en attente de Nour n'apparaît pas parmi les membres.
    expect(JSON.stringify(res.body)).not.toContain('nour');
  });
});

describe('US09 - promotion au rôle de responsable', () => {
  it('le membre promu devient responsable et accède aussitôt à la gestion du club', async () => {
    const { app, robotique, sami } = await withMembers();
    const res = await request(app).post(`${membersUrl(robotique.id)}/${sami.id}/promote`).set(auth('rania'));
    expect(res.status).toBe(200);
    expect(res.body.member).toMatchObject({ id: sami.id, role: 'responsable' });

    const me = await request(app).get('/api/me').set(auth('sami'));
    expect(me.body.user.managedClubIds).toEqual([robotique.id]);
    expect((await request(app).get(membersUrl(robotique.id)).set(auth('sami'))).status).toBe(200);
  });

  it('409 si le membre est déjà responsable', async () => {
    const { app, robotique, raniaRow } = await withMembers();
    const res = await request(app).post(`${membersUrl(robotique.id)}/${raniaRow.id}/promote`).set(auth('rania'));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ALREADY_RESPONSABLE');
  });
});

describe('US09 - retrait d’un membre', () => {
  it('retire le membre (204) : il disparaît de la liste', async () => {
    const { app, robotique, lina } = await withMembers();
    expect((await request(app).delete(`${membersUrl(robotique.id)}/${lina.id}`).set(auth('rania'))).status).toBe(204);
    const list = await request(app).get(membersUrl(robotique.id)).set(auth('rania'));
    expect(list.body.members.map((m: { id: string }) => m.id)).not.toContain(lina.id);
  });

  it('le club garde au moins un responsable', async () => {
    const { app, robotique, raniaRow } = await withMembers();
    const res = await request(app).delete(`${membersUrl(robotique.id)}/${raniaRow.id}`).set(auth('root'));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LAST_RESPONSABLE');
  });

  it('un responsable ne peut pas se retirer lui-même, mais peut retirer un autre responsable', async () => {
    const { app, robotique, sami, raniaRow } = await withMembers();
    await request(app).post(`${membersUrl(robotique.id)}/${sami.id}/promote`).set(auth('rania'));

    const self = await request(app).delete(`${membersUrl(robotique.id)}/${raniaRow.id}`).set(auth('rania'));
    expect(self.status).toBe(409);
    expect(self.body.error.code).toBe('SELF_REMOVAL');

    expect((await request(app).delete(`${membersUrl(robotique.id)}/${raniaRow.id}`).set(auth('sami'))).status).toBe(204);
    // Rania n'est plus responsable : elle perd l'accès à la gestion du club.
    expect((await request(app).get(membersUrl(robotique.id)).set(auth('rania'))).status).toBe(403);
  });

  it('404 pour un membre inconnu, une demande en attente ou un membre d’un autre club', async () => {
    const { app, robotique, memberships, store } = await withMembers();
    const pending = memberships.rows.find((r) => r.status === 'en_attente')!;
    const otherClubResponsable = store.rows.find((r) => r.clubId !== robotique.id)!;
    for (const id of [crypto.randomUUID(), pending.id, otherClubResponsable.id]) {
      expect((await request(app).delete(`${membersUrl(robotique.id)}/${id}`).set(auth('rania'))).status).toBe(404);
      expect((await request(app).post(`${membersUrl(robotique.id)}/${id}/promote`).set(auth('rania'))).status).toBe(404);
    }
    expect((await request(app).delete(`${membersUrl(robotique.id)}/pas-un-uuid`).set(auth('rania'))).status).toBe(400);
  });
});

describe('US09 - accès', () => {
  it('403 pour un simple membre et pour le responsable d’un autre club ; l’administrateur est autorisé', async () => {
    const { app, robotique, lina } = await withMembers();
    for (const who of ['sami', 'omar']) {
      expect((await request(app).get(membersUrl(robotique.id)).set(auth(who))).status).toBe(403);
      expect((await request(app).post(`${membersUrl(robotique.id)}/${lina.id}/promote`).set(auth(who))).status).toBe(403);
      expect((await request(app).delete(`${membersUrl(robotique.id)}/${lina.id}`).set(auth(who))).status).toBe(403);
    }
    expect((await request(app).get(membersUrl(robotique.id)).set(auth('root'))).status).toBe(200);
  });
});
