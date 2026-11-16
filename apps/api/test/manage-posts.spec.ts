import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

/** Admin « root », responsable « rania » du Club Robotique, étudiant « sami », responsable « omar » d'un autre club. */
async function withClubs() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'sami', 'omar']) {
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
  return { ...ctx, user, robotique, theatre };
}

const postsUrl = (clubId: string) => `/api/manage/clubs/${clubId}/posts`;
const reunion = { title: 'Réunion de rentrée', content: 'Mardi 18h, salle B12.' };

describe('US10 - publier une annonce', () => {
  it('titre, contenu et image facultative ; auteur enregistré', async () => {
    const { app, robotique } = await withClubs();
    const res = await request(app)
      .post(postsUrl(robotique.id))
      .set(auth('rania'))
      .send({ ...reunion, imageUrl: 'https://exemple.tn/affiche.png' });
    expect(res.status).toBe(201);
    expect(res.body.post).toMatchObject({
      ...reunion,
      imageUrl: 'https://exemple.tn/affiche.png',
      clubId: robotique.id,
      author: { firstName: 'rania' },
    });

    const noImage = await request(app).post(postsUrl(robotique.id)).set(auth('rania')).send(reunion);
    expect(noImage.body.post.imageUrl).toBeNull();
  });

  it('apparaît immédiatement dans la liste du club, la plus récente en premier', async () => {
    const { app, robotique } = await withClubs();
    await request(app).post(postsUrl(robotique.id)).set(auth('rania')).send(reunion);
    await request(app).post(postsUrl(robotique.id)).set(auth('rania')).send({ title: 'Atelier Arduino', content: 'Jeudi.' });
    const res = await request(app).get(postsUrl(robotique.id)).set(auth('rania'));
    expect(res.status).toBe(200);
    expect(res.body.posts.map((p: { title: string }) => p.title)).toEqual(['Atelier Arduino', 'Réunion de rentrée']);
  });

  it('refuse une saisie invalide (400)', async () => {
    const { app, robotique } = await withClubs();
    const res = await request(app)
      .post(postsUrl(robotique.id))
      .set(auth('rania'))
      .send({ title: 'ab', content: '', imageUrl: 'pas-une-url' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
  });
});

describe('US10 - modifier et supprimer', () => {
  it('le responsable modifie une annonce', async () => {
    const { app, robotique } = await withClubs();
    const created = (await request(app).post(postsUrl(robotique.id)).set(auth('rania')).send(reunion)).body.post;
    const res = await request(app)
      .put(`${postsUrl(robotique.id)}/${created.id}`)
      .set(auth('rania'))
      .send({ title: 'Réunion reportée', content: 'Mercredi 18h.', imageUrl: '' });
    expect(res.status).toBe(200);
    expect(res.body.post).toMatchObject({ id: created.id, title: 'Réunion reportée', imageUrl: null });
  });

  it('le responsable supprime une annonce (204), elle disparaît de la liste', async () => {
    const { app, robotique } = await withClubs();
    const created = (await request(app).post(postsUrl(robotique.id)).set(auth('rania')).send(reunion)).body.post;
    expect((await request(app).delete(`${postsUrl(robotique.id)}/${created.id}`).set(auth('rania'))).status).toBe(204);
    expect((await request(app).get(postsUrl(robotique.id)).set(auth('rania'))).body.posts).toEqual([]);
  });

  it('404 pour une annonce inconnue ou d’un autre club', async () => {
    const { app, robotique, theatre } = await withClubs();
    const created = (await request(app).post(postsUrl(robotique.id)).set(auth('rania')).send(reunion)).body.post;
    expect((await request(app).delete(`${postsUrl(robotique.id)}/${crypto.randomUUID()}`).set(auth('rania'))).status).toBe(
      404,
    );
    // Omar gère le Théâtre : il ne peut pas atteindre l'annonce du Club Robotique via son propre club.
    const viaOtherClub = await request(app).put(`${postsUrl(theatre.id)}/${created.id}`).set(auth('omar')).send(reunion);
    expect(viaOtherClub.status).toBe(404);
  });
});

describe('US10 - réservé aux responsables du club et aux administrateurs', () => {
  it('403 pour un étudiant et pour le responsable d’un autre club', async () => {
    const { app, robotique } = await withClubs();
    const created = (await request(app).post(postsUrl(robotique.id)).set(auth('rania')).send(reunion)).body.post;
    for (const who of ['sami', 'omar']) {
      expect((await request(app).post(postsUrl(robotique.id)).set(auth(who)).send(reunion)).status).toBe(403);
      expect((await request(app).put(`${postsUrl(robotique.id)}/${created.id}`).set(auth(who)).send(reunion)).status).toBe(
        403,
      );
      expect((await request(app).delete(`${postsUrl(robotique.id)}/${created.id}`).set(auth(who))).status).toBe(403);
    }
  });

  it('un administrateur peut gérer les annonces de n’importe quel club', async () => {
    const { app, robotique } = await withClubs();
    expect((await request(app).post(postsUrl(robotique.id)).set(auth('root')).send(reunion)).status).toBe(201);
  });
});
