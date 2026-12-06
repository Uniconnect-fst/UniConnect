import { describe, expect, it } from 'vitest';
import { can, type Actor } from './permissions.js';
import { adminUserQuerySchema, clubStatusSchema, updateUserSchema } from './schemas.js';

const actor = (role: Actor['role'], status: Actor['status'] = 'actif'): Actor => ({ role, status, managedClubIds: [] });

describe('V2 - permissions', () => {
  it('comptes, chiffres clés et activation des clubs : administrateurs actifs uniquement', () => {
    for (const action of ['user:manage', 'stats:view', 'club:toggle'] as const) {
      expect(can(actor('administrateur'), action)).toBe(true);
      expect(can(actor('enseignant'), action)).toBe(false);
      expect(can(actor('etudiant'), action)).toBe(false);
      expect(can(actor('administrateur', 'suspendu'), action)).toBe(false);
      expect(can(null, action)).toBe(false);
    }
  });
  it('notifications : tout utilisateur actif connecté', () => {
    expect(can(actor('etudiant'), 'notifications:read')).toBe(true);
    expect(can(actor('etudiant', 'suspendu'), 'notifications:read')).toBe(false);
    expect(can(null, 'notifications:read')).toBe(false);
  });
});

describe('V2 - schémas', () => {
  it('updateUserSchema exige au moins un champ et refuse un rôle inconnu', () => {
    expect(updateUserSchema.safeParse({}).success).toBe(false);
    expect(updateUserSchema.safeParse({ role: 'responsable' }).success).toBe(false);
    expect(updateUserSchema.parse({ status: 'suspendu' })).toEqual({ status: 'suspendu' });
    expect(updateUserSchema.parse({ role: 'enseignant', status: 'actif' })).toEqual({ role: 'enseignant', status: 'actif' });
  });
  it('clubStatusSchema attend un booléen', () => {
    expect(clubStatusSchema.parse({ isActive: false })).toEqual({ isActive: false });
    expect(clubStatusSchema.safeParse({ isActive: 'oui' }).success).toBe(false);
  });
  it('adminUserQuerySchema : recherche facultative et rognée', () => {
    expect(adminUserQuerySchema.parse({})).toEqual({ q: '' });
    expect(adminUserQuerySchema.parse({ q: '  sami ' })).toEqual({ q: 'sami' });
  });
});
