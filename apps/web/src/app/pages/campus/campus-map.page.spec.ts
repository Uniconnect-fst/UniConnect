import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { AgendaEventDto } from '@uniconnect/shared';
import { environment } from '../../../environments/environment';
import { CAMPUS_PLACES, PLAN_SIZE } from './campus-places';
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
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    const pin = (name: string) => [...el.querySelectorAll<HTMLButtonElement>('button.pin')].find((b) => b.getAttribute('aria-label') === name)!;
    return { el, text: () => el.textContent ?? '', pin, settle };
  }

  it('affiche le plan du campus avec un repère numéroté par lieu', async () => {
    const { el } = await setup([]);
    const img = el.querySelector<HTMLImageElement>('.plan-canvas img')!;
    expect(img.getAttribute('src')).toBe('campus/fst-plan.png');
    expect(img.getAttribute('alt')).toContain('Faculté des Sciences de Tunis');
    const pins = [...el.querySelectorAll<HTMLButtonElement>('button.pin')];
    expect(pins).toHaveLength(CAMPUS_PLACES.length);
    expect(pins[0]!.textContent?.trim()).toBe('1');
    expect(el.textContent).toContain('OpenStreetMap');
  });

  it('place chaque repère en pourcentage de l’image, donc à la bonne place à toute taille', async () => {
    const { pin } = await setup([]);
    const place = CAMPUS_PLACES.find((p) => p.id === 'place-rouge')!;
    const style = pin('Place rouge').style;
    expect(parseFloat(style.left)).toBeCloseTo((place.x / PLAN_SIZE.width) * 100, 1);
    expect(parseFloat(style.top)).toBeCloseTo((place.y / PLAN_SIZE.height) * 100, 1);
  });

  it('contient le nouveau département et la place rouge', async () => {
    const { text } = await setup([]);
    expect(text()).toContain('Nouveau département');
    expect(text()).toContain('Place rouge');
  });

  it('choisir un lieu affiche sa fiche ; le choisir de nouveau la ferme', async () => {
    const { el, text, pin, settle } = await setup([]);
    pin('Place rouge').click();
    await settle();
    expect(text()).toContain('Espace extérieur');
    expect(text()).toContain('Aucun événement prévu à cet endroit');
    expect(pin('Place rouge').getAttribute('aria-pressed')).toBe('true');
    pin('Place rouge').click();
    await settle();
    expect(el.querySelector('#selected-title')).toBeNull();
  });

  it('liste les événements dont le lieu correspond, sans tenir compte des accents ni de la casse', async () => {
    const { text, pin, settle } = await setup([
      event({ id: 'e1', title: 'Soirée jeux', location: 'PLACE ROUGE' }),
      event({ id: 'e2', title: 'Atelier Flutter', location: 'Salle B204' }),
      event({ id: 'e3', title: 'Cours ouvert', location: 'Amphi A' }),
    ]);
    pin('Place rouge').click();
    await settle();
    const here = text().slice(text().indexOf('Événements prévus ici'));
    expect(here).toContain('Soirée jeux');
    expect(here.slice(0, here.indexOf('Où se passent'))).not.toContain('Atelier Flutter');

    pin('Amphis A, B et C').click();
    await settle();
    expect(text().slice(text().indexOf('Événements prévus ici'))).toContain('Cours ouvert');
  });

  it('un événement créé avec un lieu du plan apparaît sur ce lieu, avec son nom exact', async () => {
    const { text, pin, settle } = await setup([
      event({ id: 'e9', title: 'Révisions', location: 'Salles d’enseignement « ME »' }),
      event({ id: 'e8', title: 'Examen blanc', location: 'Salles d’enseignement « S »' }),
    ]);
    pin('Salles d’enseignement « ME »').click();
    await settle();
    const here = text().slice(text().indexOf('Événements prévus ici'));
    expect(here).toContain('Révisions');
    expect(here.slice(0, here.indexOf('Où se passent'))).not.toContain('Examen blanc');
  });

  it('affiche la situation dans la ville, l’itinéraire et OpenStreetMap, dans un nouvel onglet', async () => {
    const { el } = await setup([]);
    const frame = el.querySelector<HTMLIFrameElement>('iframe')!;
    expect(frame.getAttribute('src')).toBe(FST_EMBED_URL);
    expect(frame.getAttribute('src')).toContain(`marker=${FST.lat}%2C${FST.lon}`);
    const links = [...el.querySelectorAll<HTMLAnchorElement>('a.btn[target=_blank]')];
    expect(links.map((a) => a.textContent?.trim())).toEqual(['Itinéraire', 'Ouvrir dans OpenStreetMap']);
    for (const a of links) expect(a.getAttribute('rel')).toContain('noopener');
  });

  it('liste les prochains événements avec leur lieu', async () => {
    const { text } = await setup([event({}), event({ id: 'e2', title: 'Soirée improvisation', location: 'Salle polyvalente' })]);
    expect(text()).toContain('Atelier : Introduction à Flutter');
    expect(text()).toContain('Salle polyvalente');
  });

  it('le plan reste affiché si les événements ne se chargent pas', async () => {
    const { el, text } = await setup('error');
    expect(el.querySelector('.plan-canvas img')).not.toBeNull();
    expect(text()).toContain('n’ont pas pu être chargés');
  });
});
