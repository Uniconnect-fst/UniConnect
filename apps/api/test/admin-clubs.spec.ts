import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const auth = (id: string) => ({ Authorization: `Bearer ${id}` });

async function withAdminAndStudent() {
  const ctx = setup({}, ['root@fst.utm.tn']);
  await request(ctx.app).get('/api/me').set(auth('root'));
  await request(ctx.app).get('/api/me').set(auth('sami'));
  const student = ctx.users.users.find((u) => u.clerkId === 'sami')!;
  return { ...ctx, student };
}

describe('US02 - acces selon le role', () => {
  it('403 pour un etudiant sur les routes admin', async () => {
    const { app, student } = await withAdminAndStudent();
    const body = { name: 'Club Robotique', category: 'tech', responsableId: student.id };
    expect((await request(app).post('/api/admin/clubs').set(auth('sami')).send(body)).status).toBe(403);
    expect((await request(app).get('/api/admin/students').set(auth('sami'))).status).toBe(403);
  });
});

describe('US17 - creation d un club', () => {
  it('recherche un etudiant a designer', async () => {
    const { app } = await withAdminAndStudent();
    const res = await request(app).get('/api/admin/students?q=sam').set(auth('root'));
    expect(res.status).toBe(200);
    expect(res.body.students.map((s: { email: string }) => s.email)).toEqual(['sami@fst.utm.tn']);
  });

  it('cree le club, URL generee, responsable obtient la gestion', async () => {
    const { app, student, users } = await withAdminAndStudent();
    const res = await request(app)
      .post('/api/admin/clubs')
      .set(auth('root'))
      .send({ name: 'Club Robotique', description: 'Robots', category: 'tech', responsableId: student.id });
    expect(res.status).toBe(201);
    expect(res.body.club).toMatchObject({ slug: 'club-robotique', name: 'Club Robotique', category: 'tech' });
    expect(users.users.find((u) => u.id === student.id)!.managedClubIds).toEqual([res.body.club.id]);
    const me = await request(app).get('/api/me').set(auth('sami'));
    expect(me.body.user.managedClubIds).toEqual([res.body.club.id]);
  });

  it('URL unique : suffixe en cas de nom identique', async () => {
    const { app, student } = await withAdminAndStudent();
    const body = { name: 'Club Robotique', category: 'tech', responsableId: student.id };
    await request(app).post('/api/admin/clubs').set(auth('root')).send(body);
    const second = await request(app).post('/api/admin/clubs').set(auth('root')).send(body);
    expect(second.body.club.slug).toBe('club-robotique-2');
  });

  it('valide la saisie et le responsable', async () => {
    const { app, student } = await withAdminAndStudent();
    const bad = await request(app).post('/api/admin/clubs').set(auth('root')).send({ name: 'a', category: 'x' });
    expect(bad.status).toBe(400);
    const adminAsResponsable = await request(app)
      .post('/api/admin/clubs')
      .set(auth('root'))
      .send({ name: 'Club Test', category: 'tech', responsableId: crypto.randomUUID() });
    expect(adminAsResponsable.status).toBe(422);
    expect(student.id).toBeTruthy();
  });
});