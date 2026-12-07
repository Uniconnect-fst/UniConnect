import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });
const profile = { filiere: 'Informatique', niveau: 'L3', bio: 'Passionnée de robots.', avatarUrl: 'https://img.clerk.com/photo' };
const empty = { filiere: null, niveau: null, bio: null, avatarUrl: null };

describe('US24 - profil de l’étudiant', () => {
  it('vide au départ, puis enregistré et relu ; la photo suit dans /me', async () => {
    const { app } = setup();
    expect((await request(app).get('/api/me/profile').set(auth('nour'))).body.profile).toEqual(empty);
    const res = await request(app).put('/api/me/profile').set(auth('nour')).send(profile);
    expect(res.status).toBe(200);
    expect(res.body.profile).toEqual(profile);
    expect((await request(app).get('/api/me/profile').set(auth('nour'))).body.profile).toEqual(profile);
    expect((await request(app).get('/api/me').set(auth('nour'))).body.user.avatarUrl).toBe(profile.avatarUrl);
    // Le profil d'un autre étudiant n'est pas touché.
    expect((await request(app).get('/api/me/profile').set(auth('sami'))).body.profile).toEqual(empty);
  });

  it('un champ vide est effacé', async () => {
    const { app } = setup();
    await request(app).put('/api/me/profile').set(auth('nour')).send(profile);
    const res = await request(app).put('/api/me/profile').set(auth('nour')).send({ filiere: ' ', niveau: '', bio: '', avatarUrl: null });
    expect(res.body.profile).toEqual(empty);
  });

  it.each([
    { filiere: 'x' },
    { niveau: 'L9' },
    { bio: 'a'.repeat(501) },
    { avatarUrl: 'https://exemple.tn/photo.png' },
    { avatarUrl: 'javascript:alert(1)' },
  ])('refuse un champ invalide %#', async (patch) => {
    const { app } = setup();
    const res = await request(app).put('/api/me/profile').set(auth('nour')).send({ ...profile, ...patch });
    expect(res.status).toBe(400);
    expect((await request(app).get('/api/me/profile').set(auth('nour'))).body.profile).toEqual(empty);
  });

  it('ne permet pas de changer son rôle', async () => {
    const { app, users } = setup();
    await request(app).put('/api/me/profile').set(auth('nour')).send({ ...profile, role: 'administrateur' });
    expect(users.users[0]!.role).toBe('etudiant');
  });

  it('réservé aux étudiants connectés', async () => {
    const { app } = setup({}, ['root@fst.utm.tn']);
    expect((await request(app).put('/api/me/profile').send(profile)).status).toBe(401);
    expect((await request(app).put('/api/me/profile').set(auth('root')).send(profile)).status).toBe(403);
  });

  it('le responsable voit le profil dans la demande d’adhésion', async () => {
    const { app, users } = setup({}, ['root@fst.utm.tn']);
    for (const id of ['root', 'resp', 'nour']) await request(app).get('/api/me').set(auth(id));
    const created = await request(app)
      .post('/api/admin/clubs')
      .set(auth('root'))
      .send({ name: 'Club Robotique', category: 'tech', responsableId: users.users[1]!.id });
    const clubId = created.body.club.id;
    await request(app).put('/api/me/profile').set(auth('nour')).send(profile);
    await request(app).post(`/api/clubs/${clubId}/membership`).set(auth('nour')).send({});
    const res = await request(app).get(`/api/manage/clubs/${clubId}/requests`).set(auth('resp'));
    expect(res.body.requests[0].student).toMatchObject(profile);
  });
});
