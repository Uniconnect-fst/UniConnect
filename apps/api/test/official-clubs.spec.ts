import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

/** « root » est administrateur, « prof » enseignant, « rania » étudiante ; chacun des deux premiers crée un club. */
async function withClubs() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'prof', 'rania']) await request(ctx.app).get('/api/me').set(auth(id));
  const user = (id: string) => ctx.users.users.find((u) => u.clerkId === id)!;
  user('prof').role = 'enseignant';
  const create = (as: string, name: string) =>
    request(ctx.app)
      .post('/api/admin/clubs')
      .set(auth(as))
      .send({ name, category: 'tech', responsableId: user('rania').id, isOfficial: as === 'root' });
  const official = await create('prof', 'Club Officiel');
  const other = await create('root', 'Club Libre');
  const toggle = (as: string, id: string, isActive: boolean) =>
    request(ctx.app).patch(`/api/admin/clubs/${id}/status`).set(auth(as)).send({ isActive });
  const supervised = async (as: string) =>
    (await request(ctx.app).get('/api/admin/clubs').set(auth(as))).body.clubs.map((c: { name: string }) => c.name);
  return { ...ctx, official, other, officialId: official.body.club.id as string, otherId: other.body.club.id as string, toggle, supervised };
}

describe('US20 - clubs officiels de l’enseignant', () => {
  it('un club créé par un enseignant est toujours officiel, celui d’un administrateur ne l’est pas', async () => {
    const { app, official, other } = await withClubs();
    expect(official.status).toBe(201);
    expect(official.body.club.isOfficial).toBe(true);
    expect(other.body.club.isOfficial).toBe(false);
    // L'annuaire public renvoie l'information du badge « officiel ».
    const clubs = (await request(app).get('/api/clubs')).body.clubs as { name: string; isOfficial: boolean }[];
    expect(clubs.map((c) => [c.name, c.isOfficial])).toEqual([
      ['Club Libre', false],
      ['Club Officiel', true],
    ]);
  });

  it('l’enseignant désactive et réactive un club officiel', async () => {
    const { officialId, toggle } = await withClubs();
    expect((await toggle('prof', officialId, false)).body.club.isActive).toBe(false);
    expect((await toggle('prof', officialId, true)).body.club.isActive).toBe(true);
  });

  it('mais pas un club non officiel', async () => {
    const { clubs, otherId, toggle } = await withClubs();
    expect((await toggle('prof', otherId, false)).status).toBe(403);
    expect(clubs.clubs.find((c) => c.id === otherId)!.isActive).toBe(true);
    expect((await toggle('root', otherId, false)).status).toBe(200);
    expect((await toggle('prof', otherId, true)).status).toBe(403);
    expect((await toggle('prof', crypto.randomUUID(), false)).status).toBe(404);
  });

  it('liste de supervision : officiels pour l’enseignant (désactivés compris), tous pour l’administrateur', async () => {
    const { officialId, toggle, supervised } = await withClubs();
    await toggle('prof', officialId, false);
    expect(await supervised('prof')).toEqual(['Club Officiel']);
    expect(await supervised('root')).toEqual(['Club Libre', 'Club Officiel']);
  });

  it('un étudiant n’y a pas accès, et l’enseignant n’a pas le reste de l’administration', async () => {
    const { app, officialId, toggle } = await withClubs();
    expect((await request(app).get('/api/admin/clubs')).status).toBe(401);
    expect((await request(app).get('/api/admin/clubs').set(auth('rania'))).status).toBe(403);
    expect((await toggle('rania', officialId, false)).status).toBe(403);
    for (const path of ['users', 'stats', 'reports']) {
      expect((await request(app).get(`/api/admin/${path}`).set(auth('prof'))).status).toBe(403);
    }
  });
});
