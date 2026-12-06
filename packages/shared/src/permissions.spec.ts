import { describe, expect, it } from 'vitest';
import { can, canSeeContent, canSuperviseClub, type Actor } from './permissions.js';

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
  it('enseignant (US20) : clubs officiels, sans l administration', () => {
    const e = actor({ role: 'enseignant' });
    for (const action of ['nav:clubs-officiels', 'club:create', 'user:search', 'club:toggle'] as const) {
      expect(can(e, action)).toBe(true);
      expect(can(actor({ role: 'enseignant', status: 'suspendu' }), action)).toBe(false);
    }
    expect(can(e, 'nav:administration')).toBe(false);
    expect(can(e, 'club:manage', { clubId: 'x' })).toBe(false);
    expect(can(actor(), 'nav:clubs-officiels')).toBe(false);
  });
  it('canSuperviseClub (US20) : tous les clubs pour un administrateur, les officiels pour un enseignant', () => {
    const official = { isOfficial: true };
    const other = { isOfficial: false };
    expect(canSuperviseClub(actor({ role: 'administrateur' }), other)).toBe(true);
    expect(canSuperviseClub(actor({ role: 'enseignant' }), official)).toBe(true);
    expect(canSuperviseClub(actor({ role: 'enseignant' }), other)).toBe(false);
    expect(canSuperviseClub(actor({ managedClubIds: ['c1'] }), official)).toBe(false);
    expect(canSuperviseClub(null, official)).toBe(false);
  });
});
describe('canSeeContent() - US16', () => {
  const viewer = (over: Partial<Actor> & { isClubMember?: boolean } = {}) => ({ ...actor(over), isClubMember: false, ...over });

  it('un contenu public est visible de tous, même des visiteurs', () => {
    expect(canSeeContent('public', null)).toBe(true);
    expect(canSeeContent('public', viewer())).toBe(true);
  });
  it('un contenu « membres » est invisible des visiteurs et des non-membres', () => {
    expect(canSeeContent('membres', null)).toBe(false);
    expect(canSeeContent('membres', viewer())).toBe(false);
    expect(canSeeContent('membres', viewer({ role: 'enseignant' }))).toBe(false);
  });
  it('visible des membres du club (dont les responsables) et des administrateurs', () => {
    expect(canSeeContent('membres', viewer({ isClubMember: true }))).toBe(true);
    expect(canSeeContent('membres', viewer({ role: 'administrateur' }))).toBe(true);
  });
  it('jamais pour un compte suspendu', () => {
    expect(canSeeContent('membres', viewer({ isClubMember: true, status: 'suspendu' }))).toBe(false);
  });
});

describe('report:create - US21', () => {
  it('tout utilisateur connecté et actif peut signaler, quel que soit son rôle', () => {
    for (const role of ['etudiant', 'enseignant', 'administrateur'] as const) {
      expect(can(actor({ role }), 'report:create')).toBe(true);
    }
    expect(can(null, 'report:create')).toBe(false);
    expect(can(actor({ status: 'suspendu' }), 'report:create')).toBe(false);
  });
});

describe('event:register - US12', () => {
  it('réservé aux étudiants actifs, responsables de club compris', () => {
    expect(can(actor(), 'event:register')).toBe(true);
    expect(can(actor({ managedClubIds: ['c1'] }), 'event:register')).toBe(true);
    expect(can(actor({ role: 'enseignant' }), 'event:register')).toBe(false);
    expect(can(actor({ role: 'administrateur' }), 'event:register')).toBe(false);
    expect(can(actor({ status: 'suspendu' }), 'event:register')).toBe(false);
    expect(can(null, 'event:register')).toBe(false);
  });
});

describe('report:handle - US22', () => {
  it('réservé aux administrateurs actifs', () => {
    expect(can(actor({ role: 'administrateur' }), 'report:handle')).toBe(true);
    expect(can(actor({ role: 'etudiant', managedClubIds: ['c1'] }), 'report:handle')).toBe(false);
    expect(can(actor({ role: 'enseignant' }), 'report:handle')).toBe(false);
    expect(can(actor({ role: 'administrateur', status: 'suspendu' }), 'report:handle')).toBe(false);
  });
});

describe('US07 - membership:request', () => {
  const actor = (role: 'etudiant' | 'enseignant' | 'administrateur', status: 'actif' | 'suspendu' = 'actif') => ({
    role,
    status,
    managedClubIds: [],
  });
  it('réservé aux étudiants actifs', () => {
    expect(can(actor('etudiant'), 'membership:request')).toBe(true);
    expect(can(actor('enseignant'), 'membership:request')).toBe(false);
    expect(can(actor('administrateur'), 'membership:request')).toBe(false);
    expect(can(actor('etudiant', 'suspendu'), 'membership:request')).toBe(false);
    expect(can(null, 'membership:request')).toBe(false);
  });
});