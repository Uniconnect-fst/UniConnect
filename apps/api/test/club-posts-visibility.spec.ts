import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

/** Club Robotique : responsable « rania », membre « sami » ; « nour » n'est pas membre ; « root » est admin. */
async function withPosts() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'sami', 'nour']) {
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
  ctx.memberships.addRequest(robotique.id, user('nour').id); // une demande en attente ne rend pas membre

  const manageUrl = `/api/manage/clubs/${robotique.id}/posts`;
  const publish = (title: string, visibility?: 'public' | 'membres') =>
    request(ctx.app).post(manageUrl).set(auth('rania')).send({ title, content: 'Texte', visibility });
  const pub = (await publish('Portes ouvertes')).body.post;
  const internal = (await publish('Réunion interne', 'membres')).body.post;
  return { ...ctx, user, robotique, manageUrl, pub, internal };
}

const titles = (res: request.Response) => res.body.posts.map((p: { title: string }) => p.title);
const clubPosts = (clubId: string) => `/api/clubs/${clubId}/posts`;

describe('US16 - choix de la visibilité', () => {
  it('« public » par défaut ; « membres » enregistré et modifiable', async () => {
    const { app, manageUrl, pub, internal } = await withPosts();
    expect(pub.visibility).toBe('public');
    expect(internal.visibility).toBe('membres');

    const res = await request(app)
      .put(`${manageUrl}/${pub.id}`)
      .set(auth('rania'))
      .send({ title: pub.title, content: pub.content, visibility: 'membres' });
    expect(res.body.post.visibility).toBe('membres');
  });

  it('le responsable voit toutes les annonces dans « Gérer mon club »', async () => {
    const { app, manageUrl } = await withPosts();
    expect(titles(await request(app).get(manageUrl).set(auth('rania')))).toEqual(['Réunion interne', 'Portes ouvertes']);
  });
});

describe('US16 - une annonce « membres » est invisible des non-membres', () => {
  it('un non-membre (même avec une demande en attente) ne voit que les annonces publiques', async () => {
    const { app, robotique } = await withPosts();
    expect(titles(await request(app).get(clubPosts(robotique.id)).set(auth('nour')))).toEqual(['Portes ouvertes']);
  });

  it('les membres, les responsables et les administrateurs voient aussi les annonces « membres »', async () => {
    const { app, robotique } = await withPosts();
    for (const who of ['sami', 'rania', 'root']) {
      expect(titles(await request(app).get(clubPosts(robotique.id)).set(auth(who)))).toEqual([
        'Réunion interne',
        'Portes ouvertes',
      ]);
    }
  });

  it('un membre retiré du club perd l’accès aux annonces « membres »', async () => {
    const { app, robotique, members, store, user } = await withPosts();
    const row = store.rows.find((r) => r.clubId === robotique.id && r.userId === user('sami').id)!;
    await members.remove(robotique.id, row.id);
    expect(titles(await request(app).get(clubPosts(robotique.id)).set(auth('sami')))).toEqual(['Portes ouvertes']);
  });

  it('400 si l’identifiant du club est invalide', async () => {
    const { app } = await withPosts();
    expect((await request(app).get(clubPosts('pas-un-uuid')).set(auth('nour'))).status).toBe(400);
  });
});

describe('US10/US16 - visiteurs non connectés', () => {
  it('un visiteur voit les annonces publiques, pas celles réservées aux membres', async () => {
    const { app, robotique } = await withPosts();
    const res = await request(app).get(clubPosts(robotique.id));
    expect(res.status).toBe(200);
    expect(titles(res)).toEqual(['Portes ouvertes']);
  });

  it('un compte suspendu est traité comme un visiteur', async () => {
    const { app, robotique, user } = await withPosts();
    user('sami').status = 'suspendu';
    const res = await request(app).get(clubPosts(robotique.id)).set(auth('sami'));
    expect(res.status).toBe(200);
    expect(titles(res)).toEqual(['Portes ouvertes']);
  });

  it('404 si le club n’existe pas', async () => {
    const { app } = await withPosts();
    expect((await request(app).get(clubPosts(crypto.randomUUID()))).status).toBe(404);
  });

  it('les autres routes exigent toujours une connexion', async () => {
    const { app, manageUrl } = await withPosts();
    expect((await request(app).get(manageUrl)).status).toBe(401);
    expect((await request(app).get('/api/me')).status).toBe(401);
  });
});
