import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { ClubCardDto, CurrentUser } from '@uniconnect/shared';
import { AuthService } from '../../core/services/auth.service';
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

async function setup(clubs: ClubCardDto[], user: CurrentUser | null = null) {
  TestBed.configureTestingModule({
    imports: [ClubsPage],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  TestBed.inject(AuthService).user.set(user);
  const fixture = TestBed.createComponent(ClubsPage);
  const http = TestBed.inject(HttpTestingController);
  fixture.detectChanges();
  http.expectOne((r) => r.url === `${environment.apiUrl}/clubs`).flush({ clubs });
  await fixture.whenStable();
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, http, el, text: () => el.textContent ?? '' };
}

describe('ClubsPage (US03)', () => {
  it('liste les clubs avec catégorie, nombre de membres et lien vers leur page', async () => {
    const { el, text } = await setup([club({}), club({ id: 'c2', slug: 'theatre', name: 'Théâtre', category: 'arts', memberCount: 1 })]);
    expect(text()).toContain('2 clubs');
    expect(text()).toContain('Club Robotique');
    expect(text()).toContain('Tech');
    expect(text()).toContain('4 membres');
    expect(text()).toContain('1 membre');
    const links = [...el.querySelectorAll<HTMLAnchorElement>('a.club-card-name')].map((a) => a.getAttribute('href'));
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

const student: CurrentUser = {
  id: 'u1',
  email: 'nour@fst.utm.tn',
  firstName: 'Nour',
  lastName: 'Ben Ali',
  role: 'etudiant',
  status: 'actif',
  managedClubIds: [],
};

describe('ClubsPage : « Rejoindre » depuis la carte (US07)', () => {
  const actions = (el: HTMLElement) =>
    [...el.querySelectorAll('.club-card-actions')].map((a) => [...a.children].map((c) => c.textContent?.trim()).join(' '));

  it('visiteur : « Voir le profil » et « Rejoindre » (vers la connexion)', async () => {
    const { el } = await setup([club({})]);
    expect(actions(el)).toEqual(['Voir le profil Rejoindre']);
    const join = [...el.querySelectorAll<HTMLAnchorElement>('.club-card-actions a')].find((a) => a.textContent?.trim() === 'Rejoindre');
    expect(join?.getAttribute('href')).toBe('/connexion');
  });

  it('étudiant : l’état de chaque demande s’affiche sur la carte', async () => {
    const { el } = await setup(
      [
        club({ id: 'a', slug: 'a', name: 'A', membershipStatus: null }),
        club({ id: 'b', slug: 'b', name: 'B', membershipStatus: 'en_attente' }),
        club({ id: 'c', slug: 'c', name: 'C', membershipStatus: 'accepte' }),
        club({ id: 'd', slug: 'd', name: 'D', membershipStatus: 'refuse' }),
      ],
      student,
    );
    expect(actions(el)).toEqual([
      'Voir le profil Rejoindre',
      'Voir le profil ✓ Envoyée',
      'Voir le profil ✓ Membre',
      'Voir le profil Rejoindre',
    ]);
  });

  it('administrateur : pas de bouton « Rejoindre »', async () => {
    const { el } = await setup([club({})], { ...student, role: 'administrateur' });
    expect(actions(el)).toEqual(['Voir le profil']);
  });

  it('« Rejoindre » envoie la demande et la carte passe à « Envoyée »', async () => {
    const { fixture, http, el, text } = await setup([club({ membershipStatus: null })], student);
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === 'Rejoindre')!.click();
    const req = http.expectOne(`${environment.apiUrl}/clubs/c1/membership`);
    expect(req.request.method).toBe('POST');
    req.flush({ membership: {} });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(actions(el)).toEqual(['Voir le profil ✓ Envoyée']);
    expect(text()).toContain('Demande envoyée à « Club Robotique »');
  });

  it('refus de l’API : le message s’affiche et la carte reste inchangée', async () => {
    const { fixture, http, el, text } = await setup([club({ membershipStatus: null })], student);
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === 'Rejoindre')!.click();
    http
      .expectOne(`${environment.apiUrl}/clubs/c1/membership`)
      .flush({ error: { code: 'REQUEST_PENDING', message: 'Vous avez déjà une demande en attente pour ce club' } }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('Vous avez déjà une demande en attente');
    expect(actions(el)).toEqual(['Voir le profil Rejoindre']);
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
