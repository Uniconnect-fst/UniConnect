import { describe, expect, it } from 'vitest';
import { decideMembershipSchema } from './schemas.js';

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