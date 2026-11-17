import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { AgendaEventDto, ClubCardDto, CurrentUser, HomeDto } from '@uniconnect/shared';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { HomePage } from './home.page';

const club = (over: Partial<ClubCardDto>): ClubCardDto => ({
  id: 'c1',
  slug: 'club-robotique',
  name: 'Club Robotique',
  description: 'Robots et Arduino.',
  category: 'tech',
  isOfficial: false,
  isActive: true,
  logoUrl: null,
  memberCount: 12,
  ...over,
});

const atelier: AgendaEventDto = {
  id: 'e1',
  clubId: 'c1',
  title: 'Atelier Arduino',
  description: '',
  location: 'Salle B204',
  startsAt: '2026-11-25T13:00:00Z',
  endsAt: '2026-11-25T16:00:00Z',
  registrationDeadline: '2026-11-24T13:00:00Z',
  capacity: 30,
  registeredCount: 10,
  status: 'planifie',
  visibility: 'public',
  isHidden: false,
  createdAt: '2026-11-10T10:00:00Z',
  updatedAt: '2026-11-10T10:00:00Z',
  club: { id: 'c1', slug: 'club-robotique', name: 'Club Robotique' },
};

const student: CurrentUser = {
  id: 'u1',
  email: 'nour@fst.utm.tn',
  firstName: 'Nour',
  lastName: 'Ben Ali',
  role: 'etudiant',
  status: 'actif',
  managedClubIds: [],
};

describe('HomePage (US06)', () => {
  async function setup(data: HomeDto | 500, user: CurrentUser | null = null) {
    TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(AuthService).user.set(user);
    const fixture = TestBed.createComponent(HomePage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const req = http.expectOne(`${environment.apiUrl}/home`);
    if (data === 500) req.flush({ error: { code: 'INTERNAL', message: 'Erreur' } }, { status: 500, statusText: 'Server Error' });
    else req.flush(data);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const hrefs = () => [...el.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    return { fixture, http, el, text: () => el.textContent ?? '', hrefs };
  }

  it('affiche les clubs les plus suivis, dans l’ordre reçu, avec leur nombre de membres', async () => {
    const { el, text, hrefs } = await setup({
      featuredClubs: [club({ memberCount: 12 }), club({ id: 'c2', slug: 'theatre', name: 'Théâtre', memberCount: 1 })],
      upcomingEvents: [],
    });
    const names = [...el.querySelectorAll('.rank-name')].map((n) => n.textContent?.trim());
    expect(names).toEqual(['Club Robotique', 'Théâtre']);
    expect(text()).toContain('12 membres');
    expect(text()).toContain('1 membre');
    expect(hrefs()).toContain('/clubs/club-robotique');
  });

  it('affiche les prochains événements publics avec leur club organisateur', async () => {
    const { text, hrefs } = await setup({ featuredClubs: [club({})], upcomingEvents: [atelier] });
    expect(text()).toContain('Atelier Arduino');
    expect(text()).toContain('Salle B204');
    expect(hrefs()).toContain('/evenements/e1');
  });

  it('propose des liens vers l’annuaire et vers l’agenda', async () => {
    const { hrefs } = await setup({ featuredClubs: [], upcomingEvents: [] });
    expect(hrefs()).toContain('/clubs');
    expect(hrefs()).toContain('/evenements');
  });

  it('invite un visiteur à créer un compte, mais pas un étudiant connecté', async () => {
    const visitor = await setup({ featuredClubs: [], upcomingEvents: [] });
    expect(visitor.hrefs()).toContain('/inscription');
    TestBed.resetTestingModule();

    const connected = await setup({ featuredClubs: [], upcomingEvents: [] }, student);
    expect(connected.hrefs()).not.toContain('/inscription');
    expect(connected.hrefs()).toContain('/mon-espace');
    expect(connected.text()).toContain('Bonjour Nour');
  });

  it('messages clairs quand il n’y a ni club ni événement', async () => {
    const { text } = await setup({ featuredClubs: [], upcomingEvents: [] });
    expect(text()).toContain('Aucun club n’est encore ouvert');
    expect(text()).toContain('Aucun événement public n’est annoncé');
  });

  it('erreur de chargement : message et bouton pour réessayer', async () => {
    const { text, fixture, http } = await setup(500);
    expect(text()).toContain('Le programme n’a pas pu être chargé');
    const retry = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) => b.textContent?.includes('Réessayer'))!;
    retry.click();
    http.expectOne(`${environment.apiUrl}/home`).flush({ featuredClubs: [], upcomingEvents: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Le programme n’a pas pu être chargé');
  });
});
