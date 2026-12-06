import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

/** « root » est administrateur ; « sami » et « nour » sont étudiants ; « prof » deviendra enseignant. */
async function withAccounts() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'sami', 'nour', 'prof']) await request(ctx.app).get('/api/me').set(auth(id));
  const user = (id: string) => ctx.users.users.find((u) => u.clerkId === id)!;
  return { ...ctx, user };
}

describe('US19 - liste des comptes', () => {
  it('l’administrateur voit tous les comptes avec rôle et statut, et peut chercher', async () => {
    const { app } = await withAccounts();
    const all = await request(app).get('/api/admin/users').set(auth('root'));
    expect(all.status).toBe(200);
    expect(all.body.users).toHaveLength(4);
    expect(all.body.users[0]).toMatchObject({ role: expect.any(String), status: expect.any(String), createdAt: expect.any(String) });

    const found = await request(app).get('/api/admin/users?q=SAMI').set(auth('root'));
    expect(found.body.users.map((u: { email: string }) => u.email)).toEqual(['sami@fst.utm.tn']);
    expect((await request(app).get('/api/admin/users?q=zzz').set(auth('root'))).body.users).toEqual([]);
  });

  it('réservée aux administrateurs', async () => {
    const { app } = await withAccounts();
    expect((await request(app).get('/api/admin/users')).status).toBe(401);
    expect((await request(app).get('/api/admin/users').set(auth('sami'))).status).toBe(403);
  });
});

describe('US19 - rôle, suspension et réactivation', () => {
  it('change le rôle d’un compte', async () => {
    const { app, user } = await withAccounts();
    const res = await request(app).patch(`/api/admin/users/${user('prof').id}`).set(auth('root')).send({ role: 'enseignant' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: user('prof').id, role: 'enseignant' });
    expect((await request(app).get('/api/me').set(auth('prof'))).body.user.role).toBe('enseignant');
  });

  it('un administrateur ne peut ni se suspendre ni changer son propre rôle', async () => {
    const { app, user } = await withAccounts();
    for (const patch of [{ role: 'etudiant' }, { status: 'suspendu' }]) {
      const res = await request(app).patch(`/api/admin/users/${user('root').id}`).set(auth('root')).send(patch);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CANNOT_EDIT_SELF');
    }
    expect(user('root')).toMatchObject({ role: 'administrateur', status: 'actif' });
  });

  it('un compte suspendu ne peut plus se connecter, et la réactivation le rétablit', async () => {
    const { app, user, bans } = await withAccounts();
    const suspend = await request(app).patch(`/api/admin/users/${user('sami').id}`).set(auth('root')).send({ status: 'suspendu' });
    expect(suspend.body.user.status).toBe('suspendu');
    expect(bans).toEqual([{ clerkId: 'sami', banned: true }]);

    const refused = await request(app).get('/api/me').set(auth('sami'));
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('ACCOUNT_SUSPENDED');

    const restore = await request(app).patch(`/api/admin/users/${user('sami').id}`).set(auth('root')).send({ status: 'actif' });
    expect(restore.body.user.status).toBe('actif');
    expect(bans.at(-1)).toEqual({ clerkId: 'sami', banned: false });
    expect((await request(app).get('/api/me').set(auth('sami'))).status).toBe(200);
  });

  it('rien n’est envoyé à Clerk quand le statut ne change pas', async () => {
    const { app, user, bans } = await withAccounts();
    await request(app).patch(`/api/admin/users/${user('nour').id}`).set(auth('root')).send({ status: 'actif', role: 'etudiant' });
    expect(bans).toEqual([]);
  });

  it('valide la saisie : corps vide, rôle inconnu, identifiant invalide, compte inexistant', async () => {
    const { app, user } = await withAccounts();
    const patch = (id: string, body: object) => request(app).patch(`/api/admin/users/${id}`).set(auth('root')).send(body);
    expect((await patch(user('nour').id, {})).status).toBe(400);
    expect((await patch(user('nour').id, { role: 'responsable' })).status).toBe(400);
    expect((await patch('pas-un-uuid', { role: 'enseignant' })).status).toBe(400);
    expect((await patch(crypto.randomUUID(), { role: 'enseignant' })).status).toBe(404);
  });

  it('interdit aux non-administrateurs', async () => {
    const { app, user } = await withAccounts();
    const res = await request(app).patch(`/api/admin/users/${user('nour').id}`).set(auth('sami')).send({ role: 'administrateur' });
    expect(res.status).toBe(403);
    expect(user('nour').role).toBe('etudiant');
  });
});
