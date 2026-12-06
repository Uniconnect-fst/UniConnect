import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { AgendaEventDto } from '@uniconnect/shared';
import { environment } from '../../../environments/environment';
import { CampusMapPage, FST, FST_EMBED_URL } from './campus-map.page';

const event = (over: Partial<AgendaEventDto>): AgendaEventDto => ({
  id: 'e1',
  clubId: 'c1',
  title: 'Atelier : Introduction à Flutter',
  description: '',
  location: 'Salle B204',
  startsAt: '2026-12-10T16:00:00Z',
  endsAt: '2026-12-10T18:00:00Z',
  registrationDeadline: '2026-12-09T16:00:00Z',
  capacity: 40,
  registeredCount: 28,
  status: 'planifie',
  visibility: 'public',
  isHidden: false,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  club: { id: 'c1', slug: 'gdg', name: 'GDG on Campus FST' },
  ...over,
});

describe('CampusMapPage', () => {
  async function setup(events: AgendaEventDto[] | 'error') {
    TestBed.configureTestingModule({
      imports: [CampusMapPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(CampusMapPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const req = http.expectOne((r) => r.url === `${environment.apiUrl}/events`);
    if (events === 'error') req.flush({}, { status: 500, statusText: 'Server Error' });
    else req.flush({ events, page: 1, pageSize: 10, total: events.length });
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { el, text: () => el.textContent ?? '' };
  }

  it('affiche la carte OpenStreetMap centrée sur la FST, avec un marqueur', async () => {
    const { el, text } = await setup([]);
    const frame = el.querySelector<HTMLIFrameElement>('iframe')!;
    expect(frame.getAttribute('src')).toBe(FST_EMBED_URL);
    expect(frame.getAttribute('src')).toContain(`marker=${FST.lat}%2C${FST.lon}`);
    expect(frame.title).toContain('Faculté des Sciences de Tunis');
    expect(text()).toContain('Campus universitaire d’El Manar');
  });

  it('propose l’itinéraire et l’ouverture dans OpenStreetMap, dans un nouvel onglet', async () => {
    const { el } = await setup([]);
    const links = [...el.querySelectorAll<HTMLAnchorElement>('a[target=_blank]')];
    expect(links.map((a) => a.textContent?.trim())).toEqual(['Itinéraire', 'Ouvrir dans OpenStreetMap']);
    for (const a of links) {
      expect(a.getAttribute('href')).toContain('openstreetmap.org');
      expect(a.getAttribute('rel')).toContain('noopener');
    }
  });

  it('liste les prochains événements avec leur lieu', async () => {
    const { text } = await setup([event({}), event({ id: 'e2', title: 'Soirée improvisation', location: 'Salle polyvalente' })]);
    expect(text()).toContain('Atelier : Introduction à Flutter');
    expect(text()).toContain('Salle B204');
    expect(text()).toContain('Salle polyvalente');
  });

  it('la carte reste affichée si les événements ne se chargent pas', async () => {
    const { el, text } = await setup('error');
    expect(el.querySelector('iframe')).not.toBeNull();
    expect(text()).toContain('n’ont pas pu être chargés');
  });
});
