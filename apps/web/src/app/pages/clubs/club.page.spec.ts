import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import type { ClubPageDto, CurrentUser, MyMembershipDto } from '@uniconnect/shared';
import { of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { ClubPage } from './club.page';

const student: CurrentUser = {
  id: 'u1',
  email: 'nour@fst.utm.tn',
  firstName: 'Nour',
  lastName: 'Ben Ali',
  role: 'etudiant',
  status: 'actif',
  managedClubIds: [],
};

const pageDto = (membership: MyMembershipDto | null = null): ClubPageDto => ({
  club: {
    id: 'c1',
    slug: 'club-robotique',
    name: 'Club Robotique',
    description: 'Robots et Arduino.',
    category: 'tech',
    isOfficial: false,
    isActive: true,
    logoUrl: null,
    bannerUrl: null,
    memberCount: 4,
  },
  responsables: [{ id: 'r1', firstName: 'Rania', lastName: 'Gharbi' }],
  posts: [
    {
      id: 'p1',
      clubId: 'c1',
      title: 'Portes ouvertes',
      content: 'Jeudi à 14h.',
      imageUrl: null,
      visibility: 'public',
      isHidden: false,
      author: null,
      createdAt: '2026-11-14T10:00:00Z',
      updatedAt: '2026-11-14T10:00:00Z',
    },
  ],
  events: [],
  membership,
});

const membership = (status: MyMembershipDto['status']): MyMembershipDto => ({
  id: 'm1',
  clubId: 'c1',
  status,
  role: 'membre',
  message: null,
  createdAt: '2026-11-15T10:00:00Z',
  decidedAt: null,
  club: { id: 'c1', slug: 'club-robotique', name: 'Club Robotique', category: 'tech', isActive: true },
});

describe('ClubPage (US04, US07)', () => {
  const pageUrl = `${environment.apiUrl}/clubs/by-slug/club-robotique`;

  async function setup(user: CurrentUser | null, dto: ClubPageDto | 404) {
    TestBed.configureTestingModule({
      imports: [ClubPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ slug: 'club-robotique' })) } },
      ],
    });
    TestBed.inject(AuthService).user.set(user);
    const fixture = TestBed.createComponent(ClubPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const req = http.expectOne(pageUrl);
    if (dto === 404) req.flush({ error: { code: 'NOT_FOUND', message: 'Club introuvable' } }, { status: 404, statusText: 'Not Found' });
    else req.flush(dto);
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === label)!;
    return { fixture, http, el, text: () => el.textContent ?? '', button, settle };
  }

  it('affiche description, responsables, annonces et événements', async () => {
    const { text } = await setup(null, pageDto());
    expect(text()).toContain('Club Robotique');
    expect(text()).toContain('Robots et Arduino.');
    expect(text()).toContain('Rania Gharbi');
    expect(text()).toContain('Portes ouvertes');
    expect(text()).toContain('Membres');
  });

  it('affiche les trois chiffres du club : membres, événements à venir, annonces', async () => {
    const { el } = await setup(null, pageDto());
    const stats = [...el.querySelectorAll('.stat')].map((s) => [s.querySelector('dt')?.textContent?.trim(), s.querySelector('dd')?.textContent?.trim()]);
    expect(stats).toEqual([
      ['Membres', '4'],
      ['Événements à venir', '0'],
      ['Annonces', '1'],
    ]);
  });

  it('visiteur : « Rejoindre le club » mène à la connexion', async () => {
    const { el, button } = await setup(null, pageDto());
    expect(button('Rejoindre le club')).toBeUndefined();
    const link = [...el.querySelectorAll<HTMLAnchorElement>('a.btn')].find((a) => a.textContent?.trim() === 'Rejoindre le club');
    expect(link?.getAttribute('href')).toBe('/connexion');
  });

  it('onglets : « Événements » affiche les événements à venir, « Annonces » toutes les annonces', async () => {
    const { el, text, settle } = await setup(null, pageDto());
    const tab = (label: string) =>
      [...el.querySelectorAll<HTMLButtonElement>('[role=tab]')].find((b) => b.textContent?.trim() === label)!;
    expect(text()).toContain('Annonces récentes');
    tab('Événements').click();
    await settle();
    expect(text()).toContain('Aucun événement à venir.');
    expect(text()).not.toContain('Annonces récentes');
    tab('Annonces').click();
    await settle();
    expect(text()).toContain('Portes ouvertes');
  });

  it('club inconnu ou désactivé : page introuvable', async () => {
    const { text } = await setup(null, 404);
    expect(text()).toContain('Club introuvable');
  });

  it('étudiant : envoie une demande avec un message facultatif', async () => {
    const { http, el, text, button, settle } = await setup(student, pageDto());
    button('Rejoindre le club').click();
    await settle();
    const area = el.querySelector<HTMLTextAreaElement>('#join-message')!;
    area.value = 'Passionnée de robots';
    area.dispatchEvent(new Event('input'));
    await settle();
    button('Envoyer la demande').click();

    const req = http.expectOne(`${environment.apiUrl}/clubs/c1/membership`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ message: 'Passionnée de robots' });
    req.flush({ membership: membership('en_attente') });
    await settle();
    http.expectOne(pageUrl).flush(pageDto(membership('en_attente')));
    await settle();

    expect(text()).toContain('Demande envoyée');
    expect(text()).toContain('Votre demande est en attente.');
  });

  it('demande en attente : peut être annulée', async () => {
    const { http, text, button, settle } = await setup(student, pageDto(membership('en_attente')));
    button('Annuler ma demande').click();
    const req = http.expectOne(`${environment.apiUrl}/clubs/c1/membership`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ result: 'cancelled' });
    await settle();
    http.expectOne(pageUrl).flush(pageDto());
    await settle();
    expect(text()).toContain('Votre demande a été annulée.');
    expect(button('Rejoindre le club')).toBeDefined();
  });

  it('membre : quitter le club demande une confirmation', async () => {
    const { http, text, button, settle } = await setup(student, pageDto(membership('accepte')));
    expect(text()).toContain('Vous êtes membre de ce club.');
    button('Quitter le club').click();
    await settle();
    http.expectNone(`${environment.apiUrl}/clubs/c1/membership`);
    expect(text()).toContain('Quitter le club ?');
    button('Oui, quitter').click();
    http.expectOne(`${environment.apiUrl}/clubs/c1/membership`).flush({ result: 'left' });
  });

  it('administrateur : l’adhésion est réservée aux étudiants', async () => {
    const { text } = await setup({ ...student, role: 'administrateur' }, pageDto());
    expect(text()).toContain('réservée aux étudiants');
  });
});