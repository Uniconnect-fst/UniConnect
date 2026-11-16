import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

/**
 * Admin « root », responsable « rania » du Club Robotique (une annonce + un événement),
 * étudiants « sami » et « lina » qui signalent.
 */
async function withReports() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  for (const id of ['root', 'rania', 'sami', 'lina']) {
    await request(ctx.app).get('/api/me').set(auth(id));
  }
  const user = (id: string) => ctx.users.users.find((u) => u.clerkId === id)!;
  const club = (
    await request(ctx.app)
      .post('/api/admin/clubs')
      .set(auth('root'))
      .send({ name: 'Club Robotique', category: 'tech', responsableId: user('rania').id })
  ).body.club as { id: string };
  const post = (
    await request(ctx.app)
      .post(`/api/manage/clubs/${club.id}/posts`)
      .set(auth('rania'))
      .send({ title: 'Grande promo', content: 'Achetez maintenant !' })
  ).body.post as { id: string };
  const eventId = ctx.reports.addEvent(club.id, 'Soirée jeux');
  const report = async (who: string, targetType: string, targetId: string, reason = 'spam') =>
    (await request(ctx.app).post('/api/reports').set(auth(who)).send({ targetType, targetId, reason })).body
      .report as { id: string };
  return { ...ctx, user, club, post, eventId, report };
}

const queue = (app: Parameters<typeof request>[0]) => request(app).get('/api/admin/reports').set(auth('root'));
const decide = (app: Parameters<typeof request>[0], reportId: string, decision: string, who = 'root') =>
  request(app).post(`/api/admin/reports/${reportId}/decision`).set(auth(who)).send({ decision });

describe('US22 - file des signalements ouverts', () => {
  it('du plus ancien au plus récent, avec le contenu visé et l’auteur du signalement', async () => {
    const { app, post, eventId, club, report, user } = await withReports();
    const first = await report('sami', 'post', post.id);
    const second = await report('lina', 'event', eventId, 'fausse_information');
    const third = await report('sami', 'club', club.id, 'harcelement');

    const res = await queue(app);
    expect(res.status).toBe(200);
    expect(res.body.reports.map((r: { id: string }) => r.id)).toEqual([first.id, second.id, third.id]);
    expect(res.body.reports[0]).toMatchObject({
      reason: 'spam',
      status: 'ouvert',
      reporter: { id: user('sami').id, firstName: 'sami', email: 'sami@fst.utm.tn' },
      target: {
        type: 'post',
        id: post.id,
        title: 'Grande promo',
        clubName: 'Club Robotique',
        author: { id: user('rania').id },
        isHidden: false,
      },
    });
    expect(res.body.reports[1].target).toMatchObject({ type: 'event', title: 'Soirée jeux', author: null });
    expect(res.body.reports[2].target).toMatchObject({ type: 'club', title: 'Club Robotique' });
  });

  it('les signalements traités sortent de la file', async () => {
    const { app, post, eventId, report } = await withReports();
    const a = await report('sami', 'post', post.id);
    const b = await report('sami', 'event', eventId);
    await decide(app, a.id, 'ignorer');
    expect((await queue(app)).body.reports.map((r: { id: string }) => r.id)).toEqual([b.id]);
  });

  it('réservée aux administrateurs (403), connexion requise (401)', async () => {
    const { app, post, report } = await withReports();
    const r = await report('sami', 'post', post.id);
    for (const who of ['rania', 'sami']) {
      expect((await request(app).get('/api/admin/reports').set(auth(who))).status).toBe(403);
      expect((await decide(app, r.id, 'masquer', who)).status).toBe(403);
    }
    expect((await request(app).get('/api/admin/reports')).status).toBe(401);
  });
});

describe('US22 - masquer le contenu', () => {
  it('l’annonce masquée n’est plus visible que des administrateurs', async () => {
    const { app, club, post, posts, report } = await withReports();
    const r = await report('sami', 'post', post.id);

    const res = await decide(app, r.id, 'masquer');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ decision: 'masquer', status: 'traite', closedReportIds: [r.id] });
    expect(posts.posts[0]!.isHidden).toBe(true);

    const visibleTo = async (who: string) =>
      (await request(app).get(`/api/clubs/${club.id}/posts`).set(auth(who))).body.posts as { id: string }[];
    expect(await visibleTo('sami')).toEqual([]);
    // Même le responsable du club ne la voit plus, ni dans « Gérer mon club ».
    expect(await visibleTo('rania')).toEqual([]);
    const managed = await request(app).get(`/api/manage/clubs/${club.id}/posts`).set(auth('rania'));
    expect(managed.body.posts).toEqual([]);
    // L'administrateur la voit encore, signalée comme masquée.
    expect(await visibleTo('root')).toMatchObject([{ id: post.id, isHidden: true }]);
    const asAdmin = await request(app).get(`/api/manage/clubs/${club.id}/posts`).set(auth('root'));
    expect(asAdmin.body.posts).toMatchObject([{ id: post.id, isHidden: true }]);
  });

  it('un événement est masqué, un club est désactivé', async () => {
    const { app, club, clubs, eventId, reports, report } = await withReports();
    await decide(app, (await report('sami', 'event', eventId)).id, 'masquer');
    expect(reports.events.get(eventId)!.isHidden).toBe(true);
    await decide(app, (await report('sami', 'club', club.id)).id, 'masquer');
    expect(clubs.clubs[0]!.isActive).toBe(false);
  });

  it('la décision clôt tous les signalements ouverts du même contenu', async () => {
    const { app, post, eventId, reports, report } = await withReports();
    const a = await report('sami', 'post', post.id);
    const b = await report('lina', 'post', post.id, 'contenu_inapproprie');
    const other = await report('sami', 'event', eventId);
    const res = await decide(app, b.id, 'masquer');
    expect([...res.body.closedReportIds].sort()).toEqual([a.id, b.id].sort());
    expect(reports.reports.find((r) => r.id === other.id)!.status).toBe('ouvert');
  });
});

describe('US22 - ignorer', () => {
  it('le signalement est rejeté et le contenu reste visible', async () => {
    const { app, club, post, report } = await withReports();
    const r = await report('sami', 'post', post.id);
    const res = await decide(app, r.id, 'ignorer');
    expect(res.body).toEqual({ decision: 'ignorer', status: 'rejete', closedReportIds: [r.id] });
    const visible = await request(app).get(`/api/clubs/${club.id}/posts`).set(auth('lina'));
    expect(visible.body.posts).toMatchObject([{ id: post.id, isHidden: false }]);
  });
});

describe('US22 - suspendre l’auteur', () => {
  it('suspend l’auteur de l’annonce et la masque ; son compte est refusé ensuite', async () => {
    const { app, post, posts, report, user } = await withReports();
    const r = await report('sami', 'post', post.id, 'harcelement');
    const res = await decide(app, r.id, 'suspendre');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ decision: 'suspendre', status: 'traite' });
    expect(user('rania').status).toBe('suspendu');
    expect(posts.posts[0]!.isHidden).toBe(true);
    const me = await request(app).get('/api/me').set(auth('rania'));
    expect(me.status).toBe(403);
    expect(me.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('409 si le contenu n’a pas d’auteur (événement, club) ; rien n’est modifié', async () => {
    const { app, club, eventId, reports, report } = await withReports();
    for (const [type, id] of [
      ['event', eventId],
      ['club', club.id],
    ] as const) {
      const r = await report('sami', type, id);
      const res = await decide(app, r.id, 'suspendre');
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('NO_AUTHOR');
      expect(reports.reports.find((x) => x.id === r.id)!.status).toBe('ouvert');
    }
    expect(reports.events.get(eventId)!.isHidden).toBe(false);
  });

  it('un administrateur ne peut pas être suspendu (409)', async () => {
    const { app, club, report, user } = await withReports();
    const adminPost = (
      await request(app)
        .post(`/api/manage/clubs/${club.id}/posts`)
        .set(auth('root'))
        .send({ title: 'Message officiel', content: 'Bonne rentrée.' })
    ).body.post as { id: string };
    const r = await report('sami', 'post', adminPost.id);
    const res = await decide(app, r.id, 'suspendre');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CANNOT_SUSPEND_ADMIN');
    expect(user('root').status).toBe('actif');
  });
});

describe('US22 - chaque décision enregistre son auteur et sa date', () => {
  it('handledBy = administrateur, handledAt renseigné', async () => {
    const { app, post, reports, report, user } = await withReports();
    const r = await report('sami', 'post', post.id);
    expect(reports.reports[0]).toMatchObject({ handledBy: null, handledAt: null });
    await decide(app, r.id, 'ignorer');
    const stored = reports.reports[0]!;
    expect(stored.handledBy).toBe(user('root').id);
    expect(Date.parse(stored.handledAt!)).not.toBeNaN();
  });

  it('409 sur un signalement déjà traité, 404 s’il n’existe pas, 400 si la décision est invalide', async () => {
    const { app, post, report } = await withReports();
    const r = await report('sami', 'post', post.id);
    await decide(app, r.id, 'ignorer');
    const again = await decide(app, r.id, 'masquer');
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_HANDLED');
    expect((await decide(app, crypto.randomUUID(), 'masquer')).status).toBe(404);
    expect((await decide(app, r.id, 'supprimer')).status).toBe(400);
    expect((await decide(app, 'pas-un-id', 'masquer')).status).toBe(400);
  });
});

describe('US22 - une annonce masquée échappe à ses responsables', () => {
  it('le responsable ne peut plus la modifier ni la supprimer (404) ; l’administrateur si', async () => {
    const { app, club, post, posts, report } = await withReports();
    await decide(app, (await report('sami', 'post', post.id)).id, 'masquer');
    const url = `/api/manage/clubs/${club.id}/posts/${post.id}`;
    const body = { title: 'Promo corrigée', content: 'Rien à vendre.' };

    expect((await request(app).put(url).set(auth('rania')).send(body)).status).toBe(404);
    expect((await request(app).delete(url).set(auth('rania'))).status).toBe(404);
    expect(posts.posts[0]!.title).toBe('Grande promo');

    expect((await request(app).put(url).set(auth('root')).send(body)).status).toBe(200);
    expect((await request(app).delete(url).set(auth('root'))).status).toBe(204);
  });
});

describe('US22 - un club masqué est désactivé', () => {
  it('ses responsables ne le gèrent plus ; ses annonces ne sont visibles que des administrateurs', async () => {
    const { app, club, report } = await withReports();
    await decide(app, (await report('sami', 'club', club.id)).id, 'masquer');

    const me = await request(app).get('/api/me').set(auth('rania'));
    expect(me.body.user.managedClubIds).toEqual([]);
    expect((await request(app).get('/api/manage/clubs').set(auth('rania'))).status).toBe(403);
    expect((await request(app).get(`/api/manage/clubs/${club.id}/posts`).set(auth('rania'))).status).toBe(403);

    const posts = (who?: string) => {
      const req = request(app).get(`/api/clubs/${club.id}/posts`);
      return who ? req.set(auth(who)) : req;
    };
    expect((await posts()).status).toBe(404);
    expect((await posts('sami')).status).toBe(404);
    expect((await posts('rania')).status).toBe(404);
    const asAdmin = await posts('root');
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.posts).toHaveLength(1);
  });
});
