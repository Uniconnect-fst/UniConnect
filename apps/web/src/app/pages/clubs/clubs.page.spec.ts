import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { ClubCardDto } from '@uniconnect/shared';
import { environment } from '../../../environments/environment';
import { ClubsPage } from './clubs.page';

const club = (over: Partial<ClubCardDto>): ClubCardDto => ({
  id: 'c1',
  slug: 'club-robotique',
  name: 'Club Robotique',
  description: 'Robots et Arduino.',
  category: 'tech',
  isOfficial: false,
  isActive: true,
  logoUrl: null,
  memberCount: 4,
  ...over,
});

describe('ClubsPage (US03)', () => {
  async function setup(clubs: ClubCardDto[]) {
    TestBed.configureTestingModule({
      imports: [ClubsPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ClubsPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${environment.apiUrl}/clubs`).flush({ clubs });
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, http, el, text: () => el.textContent ?? '' };
  }

  it('liste les clubs avec catégorie, nombre de membres et lien vers leur page', async () => {
    const { el, text } = await setup([club({}), club({ id: 'c2', slug: 'theatre', name: 'Théâtre', category: 'arts', memberCount: 1 })]);
    expect(text()).toContain('2 clubs');
    expect(text()).toContain('Club Robotique');
    expect(text()).toContain('Tech');
    expect(text()).toContain('4 membres');
    expect(text()).toContain('1 membre');
    const links = [...el.querySelectorAll<HTMLAnchorElement>('a.club-card')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/clubs/club-robotique', '/clubs/theatre']);
  });

  it('propose un filtre par catégorie', async () => {
    const { el } = await setup([club({})]);
    const chips = [...el.querySelectorAll('.chip-btn')].map((b) => b.textContent?.trim());
    expect(chips).toEqual(['Toutes', 'Sport', 'Tech', 'Arts', 'Culture', 'Social et solidarité', 'Sciences', 'Autre']);
  });

  it('message clair quand aucun club ne correspond', async () => {
    const { text } = await setup([]);
    expect(text()).toContain('Aucun club ne correspond');
  });
});

describe('ClubsPage : recherche et filtre conservés dans l’adresse (US03)', () => {
  async function open(url: string) {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'clubs', component: ClubsPage }]), provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    const navigation = harness.navigateByUrl(url, ClubsPage);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const first = http.expectOne((r) => r.url === `${environment.apiUrl}/clubs`);
    return { harness, http, first, navigation };
  }

  it('la recherche est envoyée à l’API après une courte pause, et l’adresse la conserve', async () => {
    const { harness, http, first, navigation } = await open('/clubs');
    first.flush({ clubs: [club({}), club({ id: 'c2', slug: 'theatre', name: 'Théâtre', category: 'arts' })] });
    await navigation;
    harness.detectChanges();

    const input = (harness.routeNativeElement as HTMLElement).querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = 'robot';
    input.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 400));

    const search = http.expectOne((r) => r.url === `${environment.apiUrl}/clubs` && r.params.get('q') === 'robot');
    search.flush({ clubs: [club({})] });
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(TestBed.inject(Router).url).toContain('q=robot');
    expect((harness.routeNativeElement as HTMLElement).textContent).toContain('1 club');
  });

  it('la catégorie et la recherche de l’adresse sont appliquées dès l’ouverture de la page', async () => {
    const { first, navigation } = await open('/clubs?q=robot&categorie=tech');
    expect(first.request.params.get('q')).toBe('robot');
    expect(first.request.params.get('category')).toBe('tech');
    first.flush({ clubs: [] });
    await navigation;
  });
});
