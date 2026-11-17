/**
 * Données de démonstration UniConnect (campus de la FST) — `npm run seed`.
 *
 * - Crée 8 clubs avec responsables, membres, demandes en attente, annonces, événements et inscriptions.
 * - Relie les comptes de démonstration Clerk (adresses `...+clerk_test@example.com`) à des profils locaux
 *   (administrateur, enseignant, responsables, étudiants, un compte suspendu).
 * - Rejouable : les clubs de démonstration sont remis à zéro à chaque exécution ; rien d'autre n'est touché.
 * - Les dates sont relatives à l'exécution : relancez le script la veille d'une démonstration.
 *
 * Variables lues dans `.env` : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY et, pour relier les comptes de
 * démonstration, CLERK_SECRET_KEY (sans elle, les profils sont créés mais ne peuvent pas se connecter).
 */
import { createClerkClient } from '@clerk/express';
import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CLERK_SECRET_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis dans .env');
  process.exit(1);
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const clerk = CLERK_SECRET_KEY ? createClerkClient({ secretKey: CLERK_SECRET_KEY }) : null;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const now = Date.now();
/** Instant ISO : dans `days` jours (négatif = passé), à `hour` h UTC. */
const at = (days, hour = 16) => {
  const d = new Date(now + days * DAY);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

const fail = (what, error) => {
  console.error(`${what} : ${error.message}`);
  process.exit(1);
};

// ------------------------------------------------------------------ comptes de démonstration

const LOGINS = [
  { key: 'admin', email: 'karim.benyoussef+clerk_test@example.com', first: 'Karim', last: 'Ben Youssef', role: 'administrateur' },
  { key: 'teacher', email: 'oussama.mejri+clerk_test@example.com', first: 'Oussama', last: 'Mejri', role: 'enseignant' },
  { key: 'rania', email: 'rania.ayari+clerk_test@example.com', first: 'Rania', last: 'Ayari', filiere: 'Informatique', niveau: 'L3' },
  { key: 'nadia', email: 'nadia.trabelsi+clerk_test@example.com', first: 'Nadia', last: 'Trabelsi', filiere: 'Lettres et communication', niveau: 'L2' },
  { key: 'skander', email: 'skander.hammami+clerk_test@example.com', first: 'Skander', last: 'Hammami', filiere: 'Mathématiques', niveau: 'L3' },
  { key: 'yassine', email: 'yassine.gharbi+clerk_test@example.com', first: 'Yassine', last: 'Gharbi', filiere: 'Informatique', niveau: 'L2' },
  { key: 'hela', email: 'hela.mansouri+clerk_test@example.com', first: 'Hela', last: 'Mansouri', filiere: 'Physique', niveau: 'L1' },
  { key: 'eya', email: 'eya.chaabane+clerk_test@example.com', first: 'Eya', last: 'Chaabane', filiere: 'Informatique', niveau: 'L1' },
  { key: 'mariem', email: 'mariem.jaziri+clerk_test@example.com', first: 'Mariem', last: 'Jaziri', filiere: 'Chimie', niveau: 'L2' },
  { key: 'ines', email: 'ines.belhadj+clerk_test@example.com', first: 'Ines', last: 'Belhadj', filiere: 'Informatique', niveau: 'L3' },
  { key: 'firas', email: 'firas.dridi+clerk_test@example.com', first: 'Firas', last: 'Dridi', filiere: 'Informatique', niveau: 'M1' },
  { key: 'salma', email: 'salma.zouari+clerk_test@example.com', first: 'Salma', last: 'Zouari', filiere: 'Biologie', niveau: 'L2' },
  { key: 'amira', email: 'amira.sassi+clerk_test@example.com', first: 'Amira', last: 'Sassi', filiere: 'Mathématiques', niveau: 'L1' },
  { key: 'wassim', email: 'wassim.jlassi+clerk_test@example.com', first: 'Wassim', last: 'Jlassi', filiere: 'Physique', niveau: 'L3' },
  { key: 'youssef', email: 'youssef.masmoudi+clerk_test@example.com', first: 'Youssef', last: 'Masmoudi', filiere: 'Informatique', niveau: 'L2', status: 'suspendu' },
];

const FIRST = ['Amine', 'Sarra', 'Mehdi', 'Rim', 'Walid', 'Lina', 'Bilel', 'Nesrine', 'Aymen', 'Marwa', 'Houssem', 'Yasmine', 'Slim', 'Ons', 'Fedi', 'Cyrine', 'Anis', 'Khadija', 'Ghazi', 'Molka', 'Ramzi', 'Asma', 'Sofien', 'Ghofrane', 'Hatem', 'Imen', 'Zied', 'Rahma'];
const LAST = ['Bouzid', 'Kallel', 'Ferchichi', 'Hamdi', 'Chebbi', 'Mejri', 'Souissi', 'Ben Salah', 'Gharsallah', 'Jebali', 'Triki', 'Mnif', 'Haddad', 'Karray', 'Baccouche', 'Ayadi', 'Larbi', 'Zarrouk', 'Hajji', 'Rekik', 'Dhouib', 'Messaoud', 'Cherif', 'Khelifi', 'Nasri', 'Ouertani', 'Belaid', 'Sfaxi'];
const FILIERES = ['Informatique', 'Mathématiques', 'Physique', 'Chimie', 'Biologie', 'Géologie'];
const NIVEAUX = ['L1', 'L2', 'L3', 'M1', 'M2'];
const ascii = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, '');

const FAKES = FIRST.map((first, i) => ({
  key: `fake${i}`,
  first,
  last: LAST[i],
  email: `${ascii(first)}.${ascii(LAST[i])}@etudiant-demo.example`,
  filiere: FILIERES[i % FILIERES.length],
  niveau: NIVEAUX[i % NIVEAUX.length],
  fake: true,
}));

// Responsables sans compte de connexion (profil seul)
const RESP_FAKES = [
  { key: 'amine', first: 'Amine', last: 'Bouzid', email: 'amine.bouzid.resp@etudiant-demo.example', filiere: 'Informatique', niveau: 'M1', fake: true },
  { key: 'sarra', first: 'Sarra', last: 'Kallel', email: 'sarra.kallel.resp@etudiant-demo.example', filiere: 'Gestion', niveau: 'L3', fake: true },
  { key: 'mehdi', first: 'Mehdi', last: 'Ferchichi', email: 'mehdi.ferchichi.resp@etudiant-demo.example', filiere: 'Informatique', niveau: 'L3', fake: true },
  { key: 'lina', first: 'Lina', last: 'Hamdi', email: 'lina.hamdi.resp@etudiant-demo.example', filiere: 'Physique', niveau: 'L3', fake: true },
  { key: 'bilel', first: 'Bilel', last: 'Chebbi', email: 'bilel.chebbi.resp@etudiant-demo.example', filiere: 'Biologie', niveau: 'M1', fake: true },
];

// ------------------------------------------------------------------ clubs

const CLUBS = [
  {
    slug: 'gdg-on-campus-fst', name: 'Google Developers Group on Campus FST', category: 'tech', official: true, resp: 'rania', members: 17,
    description: 'Ateliers, conférences et projets autour des technologies Google, ouverts à tous les étudiants de la faculté.',
    posts: [
      { days: -4, title: 'Inscriptions ouvertes : atelier Flutter', content: 'Notre prochain atelier est consacré à Flutter : créez votre première application mobile en une séance. Apportez votre ordinateur, tout le reste est fourni.' },
      { days: -10, title: 'Nouvelles séances d’entraide chaque semaine', content: 'Tous les mardis à 17 h, en salle B204 : questions de cours, projets et préparation d’entretiens. Venez avec vos problèmes, repartez avec des solutions.' },
      { days: -2, title: 'Point budget et organisation du semestre', content: 'Réunion interne : budget du semestre, répartition des rôles et calendrier des événements.', visibility: 'membres' },
    ],
    events: [
      { days: 3, hour: 16, title: 'Atelier : Introduction à Flutter', location: 'Salle B204', capacity: 40, reg: 28, description: 'Une séance pratique pour construire une première application mobile avec Flutter. Aucun prérequis en mobile.' },
      { days: 10, hour: 17, title: 'Soirée de lancement des projets du semestre', location: 'Amphi A', capacity: 120, reg: 46, description: 'Présentation des projets proposés par les membres et constitution des équipes.' },
      { days: 5, hour: 15, title: 'Réunion du bureau', location: 'Salle des clubs', capacity: 20, reg: 6, visibility: 'membres', description: 'Réunion réservée aux membres du club.' },
      { days: 6, hour: 18, title: 'Conférence : le cloud pour les étudiants', location: 'Amphi B', capacity: 80, reg: 0, cancelled: true, description: 'Conférence reportée : l’intervenant n’est plus disponible.' },
    ],
  },
  {
    slug: 'securinets', name: 'Sécurinets', category: 'tech', official: false, resp: 'amine', members: 14,
    description: 'Projets, ateliers et compétitions de cybersécurité : du hacking éthique au Capture The Flag.',
    posts: [
      { days: -3, title: 'Équipe qualifiée pour la finale régionale', content: 'Bravo à nos quatre membres qualifiés pour la finale régionale de cybersécurité. Entraînement tous les soirs cette semaine.' },
      { days: -9, title: 'Cours d’initiation : réseaux et sécurité', content: 'Un cycle de quatre séances pour comprendre comment fonctionne un réseau avant de chercher à le protéger.' },
    ],
    events: [
      { days: 4, hour: 15, title: 'Initiation au hacking éthique', location: 'Laboratoire info 2', capacity: 12, reg: 12, description: 'Atelier pratique en petit groupe : les places sont comptées.' },
      { days: 12, hour: 16, title: 'Capture The Flag interne', location: 'Salle B101', capacity: 40, reg: 17, description: 'Compétition par équipes de deux, tous niveaux.' },
    ],
  },
  {
    slug: 'club-theatre', name: 'Club Théâtre', category: 'culture', official: false, resp: 'nadia', members: 16,
    description: 'Ateliers d’improvisation et spectacle de fin d’année : venez jouer, écrire ou construire les décors.',
    posts: [
      { days: -5, title: 'Auditions pour le spectacle de fin d’année', content: 'Nous cherchons des comédiens, des techniciens son et lumière et une personne pour les costumes. Aucune expérience nécessaire.' },
      { days: -1, title: 'Planning des répétitions', content: 'Répétitions les lundis et jeudis de 17 h à 19 h. Le planning détaillé est affiché devant la salle des clubs.', visibility: 'membres' },
    ],
    events: [
      { days: 2, hour: 17, title: 'Soirée improvisation', location: 'Salle polyvalente', capacity: 60, reg: 22, description: 'Une soirée d’improvisation ouverte à tous : venez regarder ou monter sur scène.' },
      { days: 1, hour: 15, title: 'Répétition ouverte', location: 'Salle polyvalente', capacity: 25, reg: 10, deadlineDays: -1, description: 'Assistez à une répétition. Les inscriptions sont closes.' },
    ],
  },
  {
    slug: 'atia', name: 'ATIA', category: 'culture', official: false, resp: 'sarra', members: 9,
    description: 'Sorties photo, montage et expositions sur le campus et dans la région.',
    posts: [{ days: -6, title: 'Exposition photo : appel à contributions', content: 'Envoyez vos trois meilleures photos du campus avant la fin du mois : une sélection sera exposée dans le hall.' }],
    events: [
      { days: 8, hour: 9, title: 'Sortie photo à Sidi Bou Saïd', location: 'Départ devant la faculté', capacity: 20, reg: 7, description: 'Une matinée de photo de rue. Transport en groupe, apportez votre appareil ou votre téléphone.' },
      { days: -5, hour: 16, title: 'Atelier montage vidéo', location: 'Salle B204', capacity: 25, reg: 18, description: 'Atelier terminé.' },
    ],
  },
  {
    slug: 'club-echecs', name: 'Club Échecs', category: 'sport', official: false, resp: 'skander', members: 12,
    description: 'Initiation et tournois amicaux : tous les niveaux sont les bienvenus, du débutant au joueur classé.',
    posts: [
      { days: -3, title: 'Tournoi amical le week-end prochain', content: 'Tournoi en cadence rapide, ouvert à tous. Les inscriptions se font ici, en ligne, jusqu’à la veille.' },
      { days: -8, title: 'Matériel disponible', content: 'Des échiquiers et des pendules sont disponibles à la salle des clubs, sur simple demande.' },
    ],
    events: [{ days: 5, hour: 14, title: 'Tournoi amical', location: 'Salle des clubs', capacity: 24, reg: 14, description: 'Tournoi en sept rondes, cadence rapide. Café offert.' }],
  },
  {
    slug: 'club-entrepreneuriat', name: 'Club Entrepreneuriat', category: 'culture', official: true, resp: 'mehdi', members: 15,
    description: 'Idées de projets, mentorat et rencontres professionnelles pour les étudiants qui veulent créer.',
    posts: [
      { days: -2, title: 'Un mentor par projet', content: 'Vous avez une idée ? Déposez-la : nous vous mettrons en relation avec un mentor du réseau d’anciens.' },
      { days: -7, title: 'Compte rendu de la dernière rencontre', content: 'Retour sur la rencontre avec trois fondateurs de start-up tunisiennes : conseils sur le financement et sur la première équipe.' },
    ],
    events: [
      { days: 7, hour: 16, title: 'Rencontre avec des fondateurs', location: 'Amphi B', capacity: 100, reg: 35, description: 'Trois fondateurs racontent leurs débuts et répondent à vos questions.' },
      { days: 14, hour: 17, title: 'Pitch night', location: 'Amphi A', capacity: 60, reg: 8, description: 'Présentez votre idée en trois minutes devant un jury d’enseignants et de professionnels.' },
    ],
  },
  {
    slug: 'club-solidarite', name: 'Club Solidarité', category: 'social', official: false, resp: 'lina', members: 8,
    description: 'Collectes, bénévolat et actions auprès des associations de la région.',
    posts: [{ days: -4, title: 'Collecte de livres : on compte sur vous', content: 'Apportez vos livres scolaires et romans en bon état : ils seront distribués à des écoles de la région.' }],
    events: [{ days: 3, hour: 10, title: 'Collecte de livres', location: 'Hall de la faculté', capacity: 30, reg: 9, description: 'Point de collecte et tri des livres, aide bienvenue.' }],
  },
  {
    slug: 'club-astronomie', name: 'Club Astronomie', category: 'science', official: false, resp: 'bilel', members: 7,
    description: 'Observation du ciel, conférences et construction de télescopes pour les curieux de l’espace.',
    posts: [{ days: -5, title: 'Soirée d’observation : matériel à prévoir', content: 'Prévoyez des vêtements chauds. Nous fournissons deux télescopes et des cartes du ciel.' }],
    events: [{ days: 6, hour: 18, title: 'Nuit d’observation de la Lune', location: 'Terrasse du bâtiment B', capacity: 25, reg: 11, description: 'Observation au télescope et initiation à la photographie lunaire.' }],
  },
];

// ------------------------------------------------------------------ 1. utilisateurs

async function clerkIdOf(email) {
  if (!clerk) return null;
  try {
    const { data } = await clerk.users.getUserList({ emailAddress: [email], limit: 1 });
    return data[0]?.id ?? null;
  } catch (e) {
    console.warn(`  Clerk indisponible pour ${email} : ${e.message}`);
    return null;
  }
}

const people = [...LOGINS, ...RESP_FAKES, ...FAKES];
const userRows = [];
let linked = 0;
for (const p of people) {
  const clerkId = p.fake ? null : await clerkIdOf(p.email);
  if (clerkId) linked += 1;
  userRows.push({
    clerk_id: clerkId ?? `seed:${p.email}`,
    email: p.email,
    first_name: p.first,
    last_name: p.last,
    role: p.role ?? 'etudiant',
    status: p.status ?? 'actif',
    filiere: p.filiere ?? null,
    niveau: p.niveau ?? null,
  });
}
{
  const { error } = await db.from('users').upsert(userRows, { onConflict: 'email' });
  if (error) fail('users', error);
}
const { data: userData, error: userError } = await db
  .from('users')
  .select('id,email')
  .in('email', people.map((p) => p.email));
if (userError) fail('lecture des users', userError);
const idOf = Object.fromEntries(people.map((p) => [p.key, userData.find((u) => u.email === p.email)?.id]));
if (Object.values(idOf).some((id) => !id)) fail('users', new Error('identifiant manquant'));

// ------------------------------------------------------------------ 2. clubs (remise à zéro du contenu de démonstration)

const { error: clubError } = await db.from('clubs').upsert(
  CLUBS.map((c) => ({
    slug: c.slug,
    name: c.name,
    description: c.description,
    category: c.category,
    is_official: c.official,
    is_active: true,
    created_by: idOf.admin,
  })),
  { onConflict: 'slug' },
);
if (clubError) fail('clubs', clubError);
const { data: clubData } = await db.from('clubs').select('id,slug').in('slug', CLUBS.map((c) => c.slug));
const clubId = Object.fromEntries(clubData.map((c) => [c.slug, c.id]));
const ids = Object.values(clubId);

for (const table of ['memberships', 'posts', 'events']) {
  const { error } = await db.from(table).delete().in('club_id', ids); // les inscriptions suivent (cascade)
  if (error) fail(`nettoyage ${table}`, error);
}

// ------------------------------------------------------------------ 3. adhésions

const memberships = [];
const poolOf = (club) => FAKES.map((f) => f.key).slice(CLUBS.indexOf(club) * 3, CLUBS.indexOf(club) * 3 + club.members).concat(FAKES.map((f) => f.key)).slice(0, club.members);
const addMember = (club, key, extra = {}) =>
  memberships.push({
    club_id: clubId[club.slug],
    user_id: idOf[key],
    status: 'accepte',
    role: 'membre',
    message: null,
    decided_by: idOf[club.resp],
    decided_at: at(-12, 10),
    created_at: at(-14, 10),
    ...extra,
  });

for (const club of CLUBS) {
  addMember(club, club.resp, { role: 'responsable', decided_by: idOf.admin, decided_at: at(-30, 10), created_at: at(-30, 10) });
  const seen = new Set([club.resp]);
  for (const key of poolOf(club)) {
    if (!seen.has(key) && seen.size < club.members) {
      seen.add(key);
      addMember(club, key);
    }
  }
}
const club = (slug) => CLUBS.find((c) => c.slug === slug);
// Comptes de démonstration : membres, demandes en attente et refus
for (const [slug, key] of [['gdg-on-campus-fst', 'yassine'], ['gdg-on-campus-fst', 'ines'], ['club-theatre', 'yassine'], ['securinets', 'firas'], ['club-echecs', 'wassim']]) {
  if (!memberships.some((m) => m.club_id === clubId[slug] && m.user_id === idOf[key])) addMember(club(slug), key);
}
const pending = (slug, key, message, daysAgo) =>
  memberships.push({
    club_id: clubId[slug], user_id: idOf[key], status: 'en_attente', role: 'membre', message,
    decided_by: null, decided_at: null, created_at: at(-daysAgo, 11),
  });
pending('gdg-on-campus-fst', 'eya', 'Bonjour, je suis en première année d’informatique et je voudrais apprendre le développement mobile.', 1);
pending('gdg-on-campus-fst', 'mariem', 'Je suis en chimie mais je code depuis le lycée : j’aimerais participer à vos ateliers.', 2);
pending('gdg-on-campus-fst', 'salma', null, 1);
pending('securinets', 'yassine', 'Passionné de sécurité informatique, je veux progresser en CTF.', 3);
pending('club-theatre', 'eya', 'J’ai fait du théâtre au lycée et je serais ravie de reprendre.', 2);
memberships.push({
  club_id: clubId['gdg-on-campus-fst'], user_id: idOf.amira, status: 'refuse', role: 'membre',
  message: 'Je voudrais rejoindre le club.', decided_by: idOf.rania, decided_at: at(-3, 14), created_at: at(-5, 9),
});
{
  const { error } = await db.from('memberships').insert(memberships);
  if (error) fail('memberships', error);
}

// ------------------------------------------------------------------ 4. annonces

const posts = CLUBS.flatMap((c) =>
  c.posts.map((p) => ({
    club_id: clubId[c.slug],
    author_id: idOf[c.resp],
    title: p.title,
    content: p.content,
    image_url: null,
    visibility: p.visibility ?? 'public',
    created_at: at(p.days, 9),
    updated_at: at(p.days, 9),
  })),
);
{
  const { error } = await db.from('posts').insert(posts);
  if (error) fail('posts', error);
}

// ------------------------------------------------------------------ 5. événements et inscriptions

const eventRows = CLUBS.flatMap((c) =>
  c.events.map((e) => {
    const start = at(e.days, e.hour);
    return {
      club_id: clubId[c.slug],
      title: e.title,
      description: e.description,
      location: e.location,
      starts_at: start,
      ends_at: at(e.days, e.hour + 2),
      registration_deadline: e.deadlineDays !== undefined ? at(e.deadlineDays, e.hour) : at(e.days - 1, e.hour),
      capacity: e.capacity,
      status: e.cancelled ? 'annule' : 'planifie',
      visibility: e.visibility ?? 'public',
    };
  }),
);
const { data: insertedEvents, error: eventError } = await db.from('events').insert(eventRows).select('id,club_id,title');
if (eventError) fail('events', eventError);

// Les comptes réservés à la démonstration en direct ne sont inscrits nulle part : Hela.
const registrants = [...FAKES, ...LOGINS.filter((l) => !['hela', 'admin', 'teacher', 'youssef', 'rania', 'nadia', 'skander'].includes(l.key))].map((p) => p.key);
const registrations = [];
for (const c of CLUBS) {
  for (const e of c.events) {
    const row = insertedEvents.find((x) => x.club_id === clubId[c.slug] && x.title === e.title);
    const forced = [];
    if (e.title === 'Atelier : Introduction à Flutter') forced.push('yassine', 'ines');
    if (e.title === 'Soirée improvisation') forced.push('yassine');
    if (e.title === 'Initiation au hacking éthique') forced.push('firas');
    const keys = [...new Set([...forced, ...registrants.slice(CLUBS.indexOf(c) * 2)])].slice(0, e.reg);
    for (const key of keys) registrations.push({ event_id: row.id, user_id: idOf[key] });
  }
}
{
  const { error } = await db.from('event_registrations').insert(registrations);
  if (error) fail('event_registrations', error);
}

// ------------------------------------------------------------------ résumé

console.log('Données de démonstration prêtes.');
console.log(`  ${CLUBS.length} clubs · ${memberships.length} adhésions · ${posts.length} annonces · ${eventRows.length} événements · ${registrations.length} inscriptions`);
console.log(`  ${people.length} profils (${linked} comptes de démonstration reliés à Clerk sur ${LOGINS.length})`);
if (clerk && linked < LOGINS.length) console.log('  Certains comptes de démonstration n’existent pas dans Clerk : ils ne pourront pas se connecter.');
console.log('Comptes de connexion (mot de passe à vérifier dans Clerk) :');
for (const l of LOGINS) console.log(`  ${(l.status === 'suspendu' ? 'suspendu' : (l.role ?? 'etudiant')).padEnd(15)} ${l.email}`);
