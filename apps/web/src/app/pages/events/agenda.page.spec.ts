import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { AgendaEventDto } from '@uniconnect/shared';
import { environment } from '../../../environments/environment';
import { AgendaPage } from './agenda.page';

describe('AgendaPage (US05)', () => {
  // Les données du test sont datées : on fige l'horloge avant leur date limite d'inscription.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  const atelier: AgendaEventDto = {
    id: 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
    clubId: 'c1',
    club: { id: 'c1', slug: 'club-robotique', name: 'Club Robotique' },
    title: 'Atelier Arduino',
    description: '',
    location: 'Salle B12',
    startsAt: '2026-12-01T17:00:00+00:00',
    endsAt: '2026-12-01T19:00:00+00:00',
    registrationDeadline: '2026-11-30T22:00:00+00:00',
    capacity: 30,
    registeredCount: 12,
    status: 'planifie',
    visibility: 'public',
    isHidden: false,
    createdAt: '2026-11-10T09:00:00Z',
    updatedAt: '2026-11-10T09:00:00Z',
  };
  const isAgenda = (page: number) => (req: { url: string; params: { get(name: string): string | null } }) =>
    req.url === `${environment.apiUrl}/events` && req.params.get('page') === String(page);

  async function setup(url = '/evenements') {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'evenements', component: AgendaPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    const fixture = TestBed.createComponent(AgendaPage);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const el = fixture.nativeElement as HTMLElement;
    const text = () => (el.textContent ?? '').replace(/\s+/g, ' ');
    return { http, router, el, text, settle };
  }

  it('liste les événements : date à l’heure du campus, lieu, club, places restantes, lien vers le détail', async () => {
    const { http, el, text, settle } = await setup();
    http.expectOne(isAgenda(1)).flush({ events: [atelier], page: 1, pageSize: 10, total: 1 });
    await settle();

    expect(text()).toContain('1 événement à venir');
    expect(text()).toContain('Atelier Arduino');
    expect(text()).toContain('mardi 1 décembre 2026 à 18:00');
    expect(text()).toContain('Salle B12');
    expect(text()).toContain('Organisé par Club Robotique');
    expect(text()).toContain('18 places restantes');
    expect(el.querySelector<HTMLAnchorElement>('.agenda-title')!.getAttribute('href')).toBe(`/evenements/${atelier.id}`);
    expect(el.querySelector('.pager')).toBeNull();
  });

  it('signale les événements complets et annulés', async () => {
    const { http, text, settle } = await setup();
    http.expectOne(isAgenda(1)).flush({
      events: [
        { ...atelier, registeredCount: 30 },
        { ...atelier, id: 'e2', title: 'Hackathon', status: 'annule' },
      ],
      page: 1,
      pageSize: 10,
      total: 2,
    });
    await settle();
    expect(text()).toContain('Complet');
    expect(text()).toContain('Annulé');
  });

  it('après la date limite d’inscription, la pastille indique « Inscriptions closes »', async () => {
    vi.setSystemTime(new Date('2026-12-01T08:00:00Z'));
    const { http, text, settle } = await setup();
    http.expectOne(isAgenda(1)).flush({ events: [atelier], page: 1, pageSize: 10, total: 1 });
    await settle();
    expect(text()).toContain('Inscriptions closes');
    expect(text()).not.toContain('places restantes');
  });
  it('message clair quand aucun événement n’est à venir', async () => {
    const { http, text, settle } = await setup();
    http.expectOne(isAgenda(1)).flush({ events: [], page: 1, pageSize: 10, total: 0 });
    await settle();
    expect(text()).toContain('Aucun événement à venir pour le moment.');
  });

  it('pagination : la page vient de l’URL, liens Précédent / Suivant', async () => {
    const { http, router, el, text, settle } = await setup('/evenements?page=2');
    http.expectOne(isAgenda(2)).flush({ events: [atelier], page: 2, pageSize: 10, total: 25 });
    await settle();

    expect(text()).toContain('Page 2 sur 3');
    const links = [...el.querySelectorAll<HTMLAnchorElement>('.pager a')].map((a) => [
      a.textContent?.trim(),
      a.getAttribute('href'),
    ]);
    expect(links).toEqual([
      ['Précédent', '/evenements?page=1'],
      ['Suivant', '/evenements?page=3'],
    ]);

    await router.navigateByUrl('/evenements?page=3');
    await settle();
    http.expectOne(isAgenda(3)).flush({ events: [], page: 3, pageSize: 10, total: 25 });
    await settle();
    expect(text()).toContain('Page 3 sur 3');
    expect(text()).not.toContain('Suivant');
  });

  it('une page invalide dans l’URL revient à la page 1 ; erreur de chargement avec « Réessayer »', async () => {
    const { http, text, settle } = await setup('/evenements?page=abc');
    http.expectOne(isAgenda(1)).flush(null, { status: 500, statusText: 'Server Error' });
    await settle();
    expect(text()).toContain('Impossible de charger l’agenda');
    expect(text()).toContain('Réessayer');
  });

  describe('filtres (US29)', () => {
    const isEvents = (req: { url: string }) => req.url === `${environment.apiUrl}/events`;
    const none = { events: [], page: 1, pageSize: 10, total: 0 };
    const change = (el: HTMLElement, selector: string, value: string) => {
      const field = el.querySelector<HTMLInputElement>(selector)!;
      field.value = value;
      field.dispatchEvent(new Event('change'));
    };

    it('les filtres de l’URL sont envoyés à l’API et affichés', async () => {
      const { http, el, settle } = await setup('/evenements?category=tech&from=2026-12-01&to=2026-12-31&club=club-robotique');
      http.expectOne((r) => r.url === `${environment.apiUrl}/clubs`).flush({ clubs: [{ id: 'c1', slug: 'club-robotique', name: 'Club Robotique' }] });
      const req = http.expectOne(isEvents);
      expect(req.request.params.toString()).toBe('page=1&club=club-robotique&category=tech&from=2026-12-01&to=2026-12-31');
      req.flush(none);
      await settle();
      expect(el.querySelector<HTMLSelectElement>('#agenda-category')!.value).toBe('tech');
      expect(el.querySelector<HTMLSelectElement>('#agenda-club')!.value).toBe('club-robotique');
      expect(el.querySelector<HTMLInputElement>('#agenda-from')!.value).toBe('2026-12-01');
    });

    it('changer un filtre garde les autres dans l’URL et revient à la page 1', async () => {
      const { http, router, el, settle } = await setup('/evenements?category=tech&page=2');
      http.expectOne(isEvents).flush({ ...none, page: 2, total: 25 });
      await settle();
      change(el, '#agenda-from', '2026-12-01');
      await settle();
      expect(router.url).toBe('/evenements?category=tech&from=2026-12-01');
      expect(http.expectOne(isEvents).request.params.toString()).toBe('page=1&category=tech&from=2026-12-01');
    });

    it('la pagination conserve les filtres', async () => {
      const { http, el, settle } = await setup('/evenements?category=tech');
      http.expectOne(isEvents).flush({ events: [atelier], page: 1, pageSize: 10, total: 25 });
      await settle();
      expect(el.querySelector('.pager a')!.getAttribute('href')).toBe('/evenements?category=tech&page=2');
    });

    it('message clair si rien ne correspond, et bouton pour tout effacer', async () => {
      const { http, router, el, text, settle } = await setup('/evenements?category=tech');
      http.expectOne(isEvents).flush(none);
      await settle();
      expect(text()).toContain('Aucun événement ne correspond à ces filtres.');
      [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Effacer les filtres'))!.click();
      await settle();
      expect(router.url).toBe('/evenements');
    });

    it('un filtre invalide dans l’URL est ignoré, les autres restent', async () => {
      const { http } = await setup('/evenements?category=xxx&from=hier&to=2026-12-31');
      expect(http.expectOne(isEvents).request.params.toString()).toBe('page=1&to=2026-12-31');
    });
  });
});
