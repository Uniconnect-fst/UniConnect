import { describe, expect, it } from 'vitest';
import { can, type Actor } from './permissions.js';

const actor = (over: Partial<Actor> = {}): Actor => ({ role: 'etudiant', status: 'actif', managedClubIds: [], ...over });

describe('can()', () => {
  it('refuse tout sans utilisateur ou si suspendu', () => {
    expect(can(null, 'nav:mon-espace')).toBe(false);
    expect(can(actor({ role: 'administrateur', status: 'suspendu' }), 'club:create')).toBe(false);
  });
  it('etudiant : Mon espace seulement', () => {
    const e = actor();
    expect(can(e, 'nav:mon-espace')).toBe(true);
    expect(can(e, 'nav:administration')).toBe(false);
    expect(can(e, 'nav:gerer-club')).toBe(false);
    expect(can(e, 'club:create')).toBe(false);
  });
  it('responsable : Gerer mon club, uniquement son club', () => {
    const r = actor({ managedClubIds: ['c1'] });
    expect(can(r, 'nav:gerer-club')).toBe(true);
    expect(can(r, 'club:manage', { clubId: 'c1' })).toBe(true);
    expect(can(r, 'club:manage', { clubId: 'c2' })).toBe(false);
    expect(can(r, 'club:manage')).toBe(false);
  });
  it('administrateur : administration, creation de club, gestion de tout club', () => {
    const a = actor({ role: 'administrateur' });
    expect(can(a, 'nav:administration')).toBe(true);
    expect(can(a, 'club:create')).toBe(true);
    expect(can(a, 'user:search')).toBe(true);
    expect(can(a, 'club:manage', { clubId: 'x' })).toBe(true);
    expect(can(a, 'nav:mon-espace')).toBe(false);
  });
  it('enseignant : pas d administration en V1', () => {
    expect(can(actor({ role: 'enseignant' }), 'club:create')).toBe(false);
  });
});