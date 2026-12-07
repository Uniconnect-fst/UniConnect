import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import type { ClubCardDto, UserRole } from '@uniconnect/shared';
import { AuthService } from '../../core/services/auth.service';
import { AdminClubsPage } from './admin-clubs.page';

const club = (over: Partial<ClubCardDto>): ClubCardDto => ({
  id: 'c1',
  slug: 'club-robotique',
  name: 'Club Robotique',
  description: '',
  category: 'tech',
  isOfficial: false,
  isActive: true,
  logoUrl: null,
  memberCount: 4,
  ...over,
});

describe('AdminClubsPage (US18)', () => {
  async function setup(clubs: ClubCardDto[], role: UserRole = 'administrateur') {
    TestBed.configureTestingModule({
      imports: [AdminClubsPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(AuthService).user.set({ id: 'u1', email: 'a@b.tn', firstName: 'A', lastName: 'B', role, status: 'actif', managedClubIds: [] });
    const fixture = TestBed.createComponent(AdminClubsPage);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${environment.apiUrl}/admin/clubs`).flush({ clubs });
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    const button = (label: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === label)!;
    return { http, el, text: () => el.textContent ?? '', button, settle };
  }

  it('liste les clubs actifs et désactivés avec leur statut', async () => {
    const { el, text } = await setup([club({}), club({ id: 'c2', slug: 'theatre', name: 'Club Théâtre', isActive: false })]);
    expect(el.querySelectorAll('.admin-row')).toHaveLength(2);
    expect(text()).toContain('Désactivé');
    expect(text()).toContain('Tech · 4 membres');
  });

  it('enseignant (US20) : clubs officiels, sans les autres onglets ; un club désactivé n’a pas de lien', async () => {
    const { el, text } = await setup([club({ isOfficial: true }), club({ id: 'c2', slug: 'x', name: 'Club X', isOfficial: true, isActive: false })], 'enseignant');
    expect(el.querySelector('h1')!.textContent).toBe('Clubs officiels');
    expect([...el.querySelectorAll('.tabs a')].map((a) => a.textContent)).toEqual(['Clubs', 'Nouveau club']);
    expect(el.querySelectorAll('a.agenda-title')).toHaveLength(1);
    expect(text()).toContain('Club X');
  });

  it('administrateur : tous les onglets', async () => {
    const { el } = await setup([club({})]);
    expect(el.querySelectorAll('.tabs a')).toHaveLength(5);
  });

  it('désactiver demande une confirmation, puis envoie le changement', async () => {
    const { http, text, button, settle } = await setup([club({})]);
    button('Désactiver').click();
    await settle();
    http.expectNone(`${environment.apiUrl}/admin/clubs/c1/status`);
    expect(text()).toContain('Retirer « Club Robotique » de l’annuaire ?');

    button('Oui, désactiver').click();
    const req = http.expectOne(`${environment.apiUrl}/admin/clubs/c1/status`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ isActive: false });
    req.flush({ club: club({ isActive: false }) });
    await settle();
    expect(text()).toContain('est désactivé');
    expect(button('Réactiver')).toBeDefined();
  });

  it('réactiver envoie le changement sans confirmation', async () => {
    const { http, text, button, settle } = await setup([club({ isActive: false })]);
    button('Réactiver').click();
    const req = http.expectOne(`${environment.apiUrl}/admin/clubs/c1/status`);
    expect(req.request.body).toEqual({ isActive: true });
    req.flush({ club: club({}) });
    await settle();
    expect(text()).toContain('est de nouveau visible');
  });

  it('filtre par nom sans tenir compte des accents', async () => {
    const { el, settle } = await setup([club({}), club({ id: 'c2', slug: 'theatre', name: 'Club Théâtre' })]);
    const input = el.querySelector<HTMLInputElement>('#club-filter')!;
    input.value = 'theatre';
    input.dispatchEvent(new Event('input'));
    await settle();
    expect([...el.querySelectorAll('.admin-row')].map((r) => r.textContent)).toEqual([expect.stringContaining('Club Théâtre')]);
  });

  it('affiche le message de l’API en cas de refus', async () => {
    const { http, text, button, settle } = await setup([club({ isActive: false })]);
    button('Réactiver').click();
    http.expectOne(`${environment.apiUrl}/admin/clubs/c1/status`).flush({ error: { code: 'NOT_FOUND', message: 'Club introuvable' } }, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(text()).toContain('Club introuvable');
  });
});
