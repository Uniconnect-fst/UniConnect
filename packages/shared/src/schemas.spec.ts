import { describe, expect, it } from 'vitest';
import {
  agendaQuerySchema,
  decideMembershipSchema,
  decideReportSchema,
  eventInputSchema,
  postInputSchema,
  reportInputSchema,
} from './schemas.js';

describe('postInputSchema (US10)', () => {
  it('titre et contenu obligatoires, espaces retirés', () => {
    expect(postInputSchema.parse({ title: '  Réunion  ', content: ' Mardi 18h ' })).toEqual({
      title: 'Réunion',
      content: 'Mardi 18h',
      imageUrl: null,
      visibility: 'public',
    });
    expect(postInputSchema.safeParse({ title: 'ab', content: 'x' }).success).toBe(false);
    expect(postInputSchema.safeParse({ title: 'Réunion', content: '   ' }).success).toBe(false);
  });
  it('image facultative : vide ou absente = null, sinon adresse http(s)', () => {
    const base = { title: 'Réunion', content: 'Mardi' };
    expect(postInputSchema.parse({ ...base, imageUrl: '' }).imageUrl).toBeNull();
    expect(postInputSchema.parse({ ...base, imageUrl: null }).imageUrl).toBeNull();
    expect(postInputSchema.parse({ ...base, imageUrl: 'https://exemple.tn/a.png' }).imageUrl).toBe(
      'https://exemple.tn/a.png',
    );
    expect(postInputSchema.safeParse({ ...base, imageUrl: 'javascript:alert(1)' }).success).toBe(false);
  });
  it('US16 : visibilité « public » par défaut, ou « membres »', () => {
    const base = { title: 'Réunion', content: 'Mardi' };
    expect(postInputSchema.parse(base).visibility).toBe('public');
    expect(postInputSchema.parse({ ...base, visibility: 'membres' }).visibility).toBe('membres');
    expect(postInputSchema.safeParse({ ...base, visibility: 'prive' }).success).toBe(false);
  });
});

describe('decideMembershipSchema (US08)', () => {
  it('accepte uniquement accepte / refuse', () => {
    expect(decideMembershipSchema.parse({ decision: 'accepte' }).decision).toBe('accepte');
    expect(decideMembershipSchema.parse({ decision: 'refuse' }).decision).toBe('refuse');
    expect(decideMembershipSchema.safeParse({ decision: 'en_attente' }).success).toBe(false);
    expect(decideMembershipSchema.safeParse({}).success).toBe(false);
  });
});
import { createClubSchema, slugify } from './schemas.js';

describe('slugify', () => {
  it('retire accents et ponctuation', () => {
    expect(slugify('Club Robotique')).toBe('club-robotique');
    expect(slugify("  Ciné-Club d'Été !! ")).toBe('cine-club-d-ete');
  });
  it('vide si aucun caractere exploitable', () => {
    expect(slugify('!!!')).toBe('');
  });
});

describe('createClubSchema', () => {
  const valid = { name: 'Club Robotique', category: 'tech', responsableId: '3f2a9c1e-8b4d-4c6a-9d1e-2b7f5a8c9d10' };
  it('accepte une saisie valide', () => {
    expect(createClubSchema.parse(valid).description).toBe('');
  });
  it('refuse categorie inconnue, nom court, responsable non uuid', () => {
    expect(createClubSchema.safeParse({ ...valid, category: 'xxx' }).success).toBe(false);
    expect(createClubSchema.safeParse({ ...valid, name: 'a' }).success).toBe(false);
    expect(createClubSchema.safeParse({ ...valid, responsableId: 'abc' }).success).toBe(false);
  });
});
describe('reportInputSchema (US21)', () => {
  const base = { targetType: 'post', targetId: '6f1c2a3b-4d5e-4f60-8a71-92b3c4d5e6f7' };
  it('motifs : spam, contenu inapproprié, harcèlement, fausse information, autre', () => {
    for (const reason of ['spam', 'contenu_inapproprie', 'harcelement', 'fausse_information']) {
      expect(reportInputSchema.parse({ ...base, reason })).toMatchObject({ reason, comment: null });
    }
    expect(reportInputSchema.safeParse({ ...base, reason: 'pas-un-motif' }).success).toBe(false);
  });
  it('commentaire facultatif, mais obligatoire pour « autre »', () => {
    expect(reportInputSchema.parse({ ...base, reason: 'spam', comment: '  Pub  ' }).comment).toBe('Pub');
    expect(reportInputSchema.safeParse({ ...base, reason: 'autre', comment: '   ' }).success).toBe(false);
    expect(reportInputSchema.parse({ ...base, reason: 'autre', comment: 'Doublon' }).comment).toBe('Doublon');
  });
  it('cible : annonce, événement ou club, identifiée par un uuid', () => {
    expect(reportInputSchema.safeParse({ ...base, targetType: 'user', reason: 'spam' }).success).toBe(false);
    expect(reportInputSchema.safeParse({ ...base, targetId: '12', reason: 'spam' }).success).toBe(false);
  });
});

describe('eventInputSchema (US11)', () => {
  const valid = {
    title: 'Atelier Arduino',
    location: 'Salle B12',
    startsAt: '2026-12-01T17:00:00Z',
    endsAt: '2026-12-01T19:00:00Z',
    registrationDeadline: '2026-11-30T22:00:00Z',
    capacity: 30,
  };
  it('accepte une saisie valide : description vide et visibilité « public » par défaut', () => {
    expect(eventInputSchema.parse({ ...valid, title: '  Atelier Arduino  ' })).toEqual({
      ...valid,
      description: '',
      visibility: 'public',
    });
  });
  it('titre, lieu et dates obligatoires', () => {
    expect(eventInputSchema.safeParse({ ...valid, title: 'ab' }).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...valid, location: ' ' }).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...valid, startsAt: 'demain' }).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...valid, endsAt: undefined }).success).toBe(false);
  });
  it('la fin doit être après le début', () => {
    expect(eventInputSchema.safeParse({ ...valid, endsAt: valid.startsAt }).success).toBe(false);
    const res = eventInputSchema.safeParse({ ...valid, endsAt: '2026-12-01T16:00:00Z' });
    expect(res.success).toBe(false);
    expect(res.error?.issues[0]?.path).toEqual(['endsAt']);
  });
  it("la date limite d'inscription ne dépasse pas le début", () => {
    expect(eventInputSchema.safeParse({ ...valid, registrationDeadline: valid.startsAt }).success).toBe(true);
    const res = eventInputSchema.safeParse({ ...valid, registrationDeadline: '2026-12-01T17:00:01Z' });
    expect(res.success).toBe(false);
    expect(res.error?.issues[0]?.path).toEqual(['registrationDeadline']);
  });
  it('compare les instants, quel que soit le fuseau saisi', () => {
    // 18:00 à Tunis (+01:00) = 17:00 UTC : la fin n'est pas après le début.
    expect(eventInputSchema.safeParse({ ...valid, endsAt: '2026-12-01T18:00:00+01:00' }).success).toBe(false);
  });
  it('capacité : entier supérieur ou égal à 1', () => {
    expect(eventInputSchema.safeParse({ ...valid, capacity: 0 }).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...valid, capacity: 2.5 }).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...valid, capacity: '30' }).success).toBe(false);
    expect(eventInputSchema.parse({ ...valid, capacity: 1 }).capacity).toBe(1);
  });
});

describe('agendaQuerySchema (US05)', () => {
  it('page 1 par défaut ; le numéro de page vient de l’URL (texte)', () => {
    expect(agendaQuerySchema.parse({})).toEqual({ page: 1 });
    expect(agendaQuerySchema.parse({ page: '3' })).toEqual({ page: 3 });
  });
  it('refuse une page nulle, négative ou non numérique', () => {
    for (const page of ['0', '-1', 'abc', '1.5']) {
      expect(agendaQuerySchema.safeParse({ page }).success).toBe(false);
    }
  });
});

describe('decideReportSchema (US22)', () => {
  it('accepte masquer, ignorer et suspendre uniquement', () => {
    for (const decision of ['masquer', 'ignorer', 'suspendre']) {
      expect(decideReportSchema.parse({ decision })).toEqual({ decision });
    }
    expect(decideReportSchema.safeParse({ decision: 'supprimer' }).success).toBe(false);
    expect(decideReportSchema.safeParse({}).success).toBe(false);
  });
});

describe('US03 / US07 - annuaire et demande d’adhésion', () => {
  it('normalizeSearch ignore accents, casse et espaces autour', async () => {
    const { normalizeSearch } = await import('./schemas.js');
    expect(normalizeSearch('  Théâtre ÉTUDIANT ')).toBe('theatre etudiant');
  });
  it('clubDirectoryQuerySchema : valeurs par défaut et catégorie contrôlée', async () => {
    const { clubDirectoryQuerySchema } = await import('./schemas.js');
    expect(clubDirectoryQuerySchema.parse({})).toEqual({ q: '' });
    expect(clubDirectoryQuerySchema.parse({ q: ' robot ', category: 'tech' })).toEqual({ q: 'robot', category: 'tech' });
    expect(clubDirectoryQuerySchema.safeParse({ category: 'xxx' }).success).toBe(false);
  });
  it('membershipRequestSchema : message facultatif, vide = null, 500 caractères au plus', async () => {
    const { membershipRequestSchema } = await import('./schemas.js');
    expect(membershipRequestSchema.parse({})).toEqual({ message: null });
    expect(membershipRequestSchema.parse({ message: '   ' })).toEqual({ message: null });
    expect(membershipRequestSchema.parse({ message: ' Bonjour ' })).toEqual({ message: 'Bonjour' });
    expect(membershipRequestSchema.safeParse({ message: 'x'.repeat(501) }).success).toBe(false);
  });
});