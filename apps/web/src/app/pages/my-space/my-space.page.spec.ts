import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { MyMembershipDto, MySpaceDto } from '@uniconnect/shared';
import { environment } from '../../../environments/environment';
import { MySpacePage } from './my-space.page';

const membership = (over: Partial<MyMembershipDto>): MyMembershipDto => ({
  id: 'm1',
  clubId: 'c1',
  status: 'accepte',
  role: 'membre',
  message: null,
  createdAt: '2026-11-10T10:00:00Z',
  decidedAt: '2026-11-11T10:00:00Z',
  club: { id: 'c1', slug: 'club-robotique', name: 'Club Robotique', category: 'tech', isActive: true },
  ...over,
});

describe('MySpacePage (US13)', () => {
  const url = `${environment.apiUrl}/me/space`;

  async function setup(space: MySpaceDto) {
    TestBed.configureTestingModule({
      imports: [MySpacePage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(MySpacePage);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(url).flush(space);
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    return { http, el, text: () => el.textContent ?? '', settle };
  }

  it('trois sections avec accès direct au club concerné', async () => {
    const theatre = { id: 'c2', slug: 'theatre', name: 'Théâtre', category: 'arts' as const, isActive: true };
    const { el, text } = await setup({
      clubs: [membership({})],
      requests: [
        membership({ id: 'm2', clubId: 'c2', status: 'en_attente', decidedAt: null, club: theatre }),
        membership({ id: 'm3', clubId: 'c3', status: 'refuse', club: { ...theatre, id: 'c3', slug: 'echecs', name: 'Échecs' } }),
      ],
      events: [],
    });
    expect(text()).toContain('Mes clubs');
    expect(text()).toContain('Mes demandes d’adhésion');
    expect(text()).toContain('Mes événements à venir');
    expect(text()).toContain('En attente');
    expect(text()).toContain('Refusée');
    const links = [...el.querySelectorAll<HTMLAnchorElement>('a.agenda-title')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/clubs/club-robotique', '/clubs/theatre', '/clubs/echecs']);
  });

  it('espace vide : propose de découvrir les clubs et l’agenda', async () => {
    const { text } = await setup({ clubs: [], requests: [], events: [] });
    expect(text()).toContain('Vous n’êtes membre d’aucun club');
    expect(text()).toContain('Découvrir les clubs');
    expect(text()).toContain('Voir l’agenda');
  });

  it('annule une demande en attente puis recharge', async () => {
    const pending = membership({ id: 'm2', status: 'en_attente', decidedAt: null });
    const { http, el, text, settle } = await setup({ clubs: [], requests: [pending], events: [] });
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === 'Annuler')!.click();
    const req = http.expectOne(`${environment.apiUrl}/clubs/c1/membership`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ result: 'cancelled' });
    await settle();
    http.expectOne(url).flush({ clubs: [], requests: [], events: [] });
    await settle();
    expect(text()).toContain('a été annulée');
    expect(text()).toContain('Aucune demande en cours.');
  });
});