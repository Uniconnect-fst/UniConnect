import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { ClubDto, MembershipRequestDto } from '@uniconnect/shared';
import { environment } from '../../../environments/environment';
import { ManageClubPage } from './manage-club.page';

describe('ManageClubPage (US08)', () => {
  const club: ClubDto = {
    id: '6f1c2a3b-4d5e-4f60-8a71-92b3c4d5e6f7',
    slug: 'club-robotique',
    name: 'Club Robotique',
    description: '',
    category: 'tech',
    isOfficial: false,
    isActive: true,
  };
  const sami: MembershipRequestDto = {
    id: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
    clubId: club.id,
    status: 'en_attente',
    message: 'J’adore les robots',
    createdAt: '2026-11-10T09:00:00Z',
    decidedAt: null,
    student: {
      id: 's1',
      email: 'sami@fst.utm.tn',
      firstName: 'Sami',
      lastName: 'Trabelsi',
      filiere: 'Informatique',
      niveau: 'L2',
    },
  };
  const requestsUrl = `${environment.apiUrl}/manage/clubs/${club.id}/requests`;

  async function setup(requests: MembershipRequestDto[] = [sami]) {
    TestBed.configureTestingModule({
      imports: [ManageClubPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ManageClubPage);
    const http = TestBed.inject(HttpTestingController);
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    http.expectOne(`${environment.apiUrl}/manage/clubs`).flush({ clubs: [club] });
    await settle();
    http.expectOne(requestsUrl).flush({ requests });
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    const text = () => el.textContent ?? '';
    const button = (label: string) =>
      [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === label)!;
    return { http, el, text, button, settle };
  }

  it('affiche les demandes en attente avec le message de l’étudiant', async () => {
    const { text } = await setup();
    expect(text()).toContain('Club Robotique');
    expect(text()).toContain('Sami Trabelsi');
    expect(text()).toContain('Informatique · L2');
    expect(text()).toContain('J’adore les robots');
    expect(text()).toContain('1 en attente');
  });

  it('indique quand il n’y a aucune demande', async () => {
    const { text } = await setup([]);
    expect(text()).toContain('Aucune demande en attente pour le moment.');
  });

  it('accepter envoie la décision, retire la demande et confirme', async () => {
    const { http, text, button, settle } = await setup();
    button('Accepter').click();
    const req = http.expectOne(`${requestsUrl}/${sami.id}/decision`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ decision: 'accepte' });
    req.flush({ request: { ...sami, status: 'accepte' } });
    await settle();
    expect(text()).toContain('Sami Trabelsi est maintenant membre du club.');
    expect(text()).toContain('Aucune demande en attente');
    // US09 : la liste des membres est chargée puis rechargée pour afficher le nouveau membre.
    expect(http.match(`${environment.apiUrl}/manage/clubs/${club.id}/members`)).toHaveLength(2);
  });

  it('refuser envoie la décision « refuse »', async () => {
    const { http, text, button, settle } = await setup();
    button('Refuser').click();
    const req = http.expectOne(`${requestsUrl}/${sami.id}/decision`);
    expect(req.request.body).toEqual({ decision: 'refuse' });
    req.flush({ request: { ...sami, status: 'refuse' } });
    await settle();
    expect(text()).toContain('La demande de Sami Trabelsi a été refusée.');
  });

  it('demande déjà traitée : affiche le message de l’API et recharge la liste', async () => {
    const { http, text, button, settle } = await setup();
    button('Accepter').click();
    http
      .expectOne(`${requestsUrl}/${sami.id}/decision`)
      .flush(
        { error: { code: 'ALREADY_DECIDED', message: 'Cette demande a déjà été traitée' } },
        { status: 409, statusText: 'Conflict' },
      );
    await settle();
    http.expectOne(requestsUrl).flush({ requests: [] });
    await settle();
    expect(text()).toContain('Cette demande a déjà été traitée');
    expect(text()).toContain('Aucune demande en attente');
  });
});
