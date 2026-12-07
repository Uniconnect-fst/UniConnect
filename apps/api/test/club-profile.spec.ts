import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

/** Club Robotique : responsable « rania » ; « nour » n'est pas membre ; « root » est admin. */
async function withClub() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'nour']) await request(ctx.app).get('/api/me').set(auth(id));
  const club = (
    await request(ctx.app)
      .post('/api/admin/clubs')
      .set(auth('root'))
      .send({ name: 'Club Robotique', category: 'tech', responsableId: ctx.users.users[1]!.id })
  ).body.club as { id: string; slug: string };
  const base = `/api/manage/clubs/${club.id}`;
  const page = async () => (await request(ctx.app).get(`/api/clubs/by-slug/${club.slug}`)).body.club;
  const upload = (kind: string, data: Buffer = PNG, type = 'image/png', as = 'rania') =>
    request(ctx.app).put(`${base}/images/${kind}`).set(auth(as)).set('Content-Type', type).send(data);
  return { ...ctx, base, page, upload };
}

describe('US15 - profil du club', () => {
  it('la description et la catégorie changent aussitôt sur la page publique', async () => {
    const { app, base, page } = await withClub();
    const res = await request(app).put(`${base}/profile`).set(auth('rania')).send({ description: ' Des robots ! ', category: 'science' });
    expect(res.status).toBe(200);
    expect(res.body.club).toMatchObject({ description: 'Des robots !', category: 'science' });
    expect(await page()).toMatchObject({ name: 'Club Robotique', description: 'Des robots !', category: 'science' });
    expect((await request(app).get(`${base}/profile`).set(auth('rania'))).body.club.category).toBe('science');
  });

  it.each([{ category: 'xxx' }, { description: 'a'.repeat(2001) }])('refuse un champ invalide %#', async (patch) => {
    const { app, base } = await withClub();
    const res = await request(app).put(`${base}/profile`).set(auth('rania')).send({ description: '', category: 'tech', ...patch });
    expect(res.status).toBe(400);
  });

  it('ne permet pas de se déclarer officiel', async () => {
    const { app, base, page } = await withClub();
    await request(app).put(`${base}/profile`).set(auth('rania')).send({ description: '', category: 'tech', isOfficial: true });
    expect((await page()).isOfficial).toBe(false);
  });

  it('logo et bannière : envoyés, visibles, puis remplacés sans garder l’ancien fichier', async () => {
    const { images, page, upload } = await withClub();
    expect((await upload('logo')).status).toBe(200);
    expect((await upload('banner')).status).toBe(200);
    const first = await page();
    expect(first.logoUrl).toMatch(/logo-.+\.png$/);
    expect(first.bannerUrl).toMatch(/banner-.+\.png$/);

    await upload('logo');
    const second = await page();
    expect(second.logoUrl).not.toBe(first.logoUrl);
    expect(second.bannerUrl).toBe(first.bannerUrl);
    expect([...images].sort()).toEqual([second.bannerUrl, second.logoUrl].sort());
  });

  it('retire une image', async () => {
    const { app, base, images, page, upload } = await withClub();
    await upload('logo');
    expect((await request(app).delete(`${base}/images/logo`).set(auth('rania'))).status).toBe(200);
    expect((await page()).logoUrl).toBeNull();
    expect(images.size).toBe(0);
  });

  it('formats et taille limités, même si le type annoncé est faux', async () => {
    const { images, upload } = await withClub();
    expect((await upload('logo', Buffer.from('<svg/>'), 'image/svg+xml')).status).toBe(415);
    expect((await upload('logo', Buffer.from('<script>'), 'image/png')).status).toBe(415);
    expect((await upload('logo', Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]))).status).toBe(413);
    expect((await upload('autre')).status).toBe(400);
    expect(images.size).toBe(0);
  });

  it('réservé aux responsables du club et aux administrateurs', async () => {
    const { app, base, upload } = await withClub();
    const body = { description: '', category: 'tech' };
    expect((await request(app).put(`${base}/profile`).send(body)).status).toBe(401);
    expect((await request(app).put(`${base}/profile`).set(auth('nour')).send(body)).status).toBe(403);
    expect((await upload('logo', PNG, 'image/png', 'nour')).status).toBe(403);
    expect((await upload('logo', PNG, 'image/png', 'root')).status).toBe(200);
  });
});
