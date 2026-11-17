import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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