import { describe, expect, it } from 'vitest';
import { decideMembershipSchema, decideReportSchema, postInputSchema, reportInputSchema } from './schemas.js';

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

describe('decideReportSchema (US22)', () => {
  it('accepte masquer, ignorer et suspendre uniquement', () => {
    for (const decision of ['masquer', 'ignorer', 'suspendre']) {
      expect(decideReportSchema.parse({ decision })).toEqual({ decision });
    }
    expect(decideReportSchema.safeParse({ decision: 'supprimer' }).success).toBe(false);
    expect(decideReportSchema.safeParse({}).success).toBe(false);
  });
});
