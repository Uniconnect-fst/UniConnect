import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { EventDto } from '@uniconnect/shared';
import { vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { campusInputToIso, ClubEventsComponent, isoToCampusInput } from './club-events.component';

describe('heure du campus (Africa/Tunis, UTC+1)', () => {
  it('convertit la saisie du formulaire en UTC, et inversement', () => {
    expect(campusInputToIso('2026-12-01T18:00')).toBe('2026-12-01T17:00:00.000Z');
    expect(campusInputToIso('2026-12-01T00:30')).toBe('2026-11-30T23:30:00.000Z');
    expect(isoToCampusInput('2026-12-01T17:00:00Z')).toBe('2026-12-01T18:00');
    expect(isoToCampusInput('2026-11-30T23:30:00+00:00')).toBe('2026-12-01T00:30');
  });
  it('saisie vide ou invalide : chaîne vide', () => {
    expect(campusInputToIso('')).toBe('');
    expect(campusInputToIso('demain')).toBe('');
  });
});

describe('ClubEventsComponent (US11)', () => {
  const clubId = '6f1c2a3b-4d5e-4f60-8a71-92b3c4d5e6f7';
  const eventsUrl = `${environment.apiUrl}/manage/clubs/${clubId}/events`;
  const atelier: EventDto = {
    id: 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
    clubId,
    title: 'Atelier Arduino',
    description: 'Initiation pour débutants.',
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

  afterEach(() => vi.restoreAllMocks());

  async function setup(events: EventDto[] = [atelier]) {
    TestBed.configureTestingModule({
      imports: [ClubEventsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ClubEventsComponent);
    fixture.componentRef.setInput('clubId', clubId);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    http.expectOne(eventsUrl).flush({ events });
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    const text = () => (el.textContent ?? '').replace(/\s+/g, ' ');
    const button = (label: string) =>
      [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === label)!;
    const type = async (selector: string, value: string) => {
      const input = el.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await settle();
    };
    const fill = async (overrides: Record<string, string> = {}) => {
      const values: Record<string, string> = {
        '#event-title': 'Hackathon',
        '#event-location': 'Amphi A',
        '#event-start': '2026-12-20T09:00',
        '#event-end': '2026-12-20T18:00',
        '#event-deadline': '2026-12-18T23:00',
        '#event-capacity': '40',
        ...overrides,
      };
      for (const [selector, value] of Object.entries(values)) await type(selector, value);
    };
    const submit = async () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle();
    };
    return { http, el, text, button, type, fill, submit, settle };
  }

  it('liste les événements : dates à l’heure du campus, lieu, inscrits / capacité', async () => {
    const { text } = await setup();
    expect(text()).toContain('Atelier Arduino');
    expect(text()).toContain('1 décembre 2026 à 18:00');
    expect(text()).toContain('Salle B12');
    expect(text()).toContain('12 / 30 inscrits');
    expect(text()).toContain('1 planifié');
  });

  describe('lieu sur le campus (facultatif)', () => {
    const select = (el: HTMLElement) => el.querySelector<HTMLSelectElement>('#event-place')!;
    const choose = async (el: HTMLElement, name: string, settle: () => Promise<void>) => {
      select(el).value = name;
      select(el).dispatchEvent(new Event('change'));
      await settle();
    };

    it('propose les lieux du plan, avec un choix vide par défaut', async () => {
      const { el } = await setup();
      const options = [...select(el).options].map((o) => o.textContent?.trim());
      expect(options[0]).toBe('Choisir un lieu du plan…');
      expect(options).toContain('Place rouge');
      expect(options).toContain('Nouveau département');
      expect(select(el).value).toBe('');
      expect(el.querySelector<HTMLAnchorElement>('a[href="/carte"]')?.getAttribute('target')).toBe('_blank');
    });

    it('choisir un lieu remplit le champ « Lieu » et l’événement est créé avec ce lieu', async () => {
      const { http, el, fill, submit, settle } = await setup();
      await fill({ '#event-location': '' });
      await choose(el, 'Place rouge', settle);
      expect(el.querySelector<HTMLInputElement>('#event-location')!.value).toBe('Place rouge');

      await submit();
      const req = http.expectOne(eventsUrl);
      expect(req.request.method).toBe('POST');
      expect(req.request.body.location).toBe('Place rouge');
      req.flush({ event: { ...atelier, id: 'new', title: 'Hackathon', location: 'Place rouge' } });
      await settle();
    });

    it('le choix est facultatif : on peut saisir un autre lieu sans rien choisir', async () => {
      const { http, el, fill, submit, settle } = await setup();
      await fill({ '#event-location': 'Salle B204' });
      expect(select(el).value).toBe('');
      await submit();
      const req = http.expectOne(eventsUrl);
      expect(req.request.body.location).toBe('Salle B204');
      req.flush({ event: { ...atelier, id: 'new2', location: 'Salle B204' } });
      await settle();
    });

    it('revenir au choix vide efface un lieu du plan, mais pas une saisie libre', async () => {
      const { el, type, settle } = await setup();
      await choose(el, 'Amphi math 1', settle);
      await choose(el, '', settle);
      expect(el.querySelector<HTMLInputElement>('#event-location')!.value).toBe('');

      await type('#event-location', 'Salle B204');
      await choose(el, '', settle);
      expect(el.querySelector<HTMLInputElement>('#event-location')!.value).toBe('Salle B204');
    });

    it('en modification, le lieu du plan de l’événement est présélectionné', async () => {
      const { el, button, settle } = await setup([{ ...atelier, location: 'Espace des clubs' }]);
      button('Modifier')!.click();
      await settle();
      expect(select(el).value).toBe('Espace des clubs');
    });
  });

  it('indique quand le club n’a aucun événement', async () => {
    const { text } = await setup([]);
    expect(text()).toContain('Aucun événement pour le moment.');
  });

  it('crée un événement : dates envoyées en UTC, liste triée par date de début', async () => {
    const { http, el, text, fill, submit, settle } = await setup();
    await fill();
    await submit();

    const req = http.expectOne(eventsUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      title: 'Hackathon',
      description: '',
      location: 'Amphi A',
      startsAt: '2026-12-20T08:00:00.000Z',
      endsAt: '2026-12-20T17:00:00.000Z',
      registrationDeadline: '2026-12-18T22:00:00.000Z',
      capacity: 40,
      visibility: 'public',
    });
    req.flush({
      event: {
        ...atelier,
        id: 'c1',
        title: 'Hackathon',
        location: 'Amphi A',
        startsAt: '2026-12-20T08:00:00+00:00',
        endsAt: '2026-12-20T17:00:00+00:00',
        registeredCount: 0,
      },
    });
    await settle();

    expect(text()).toContain('Événement créé.');
    const titles = [...el.querySelectorAll('.post strong')].map((s) => s.textContent?.trim());
    expect(titles).toEqual(['Atelier Arduino', 'Hackathon']);
    expect(el.querySelector<HTMLInputElement>('#event-title')!.value).toBe('');
  });

  it('valide la saisie avant l’envoi', async () => {
    const { http, text, fill, type, submit } = await setup();
    await fill({ '#event-end': '2026-12-20T08:00' });
    await submit();
    expect(text()).toContain('La fin doit être après le début');

    await type('#event-end', '2026-12-20T18:00');
    await type('#event-deadline', '2026-12-20T10:00');
    await submit();
    expect(text()).toContain('La date limite d\'inscription doit précéder le début');

    await type('#event-deadline', '2026-12-18T23:00');
    await type('#event-capacity', '0');
    await submit();
    expect(text()).toContain('La capacité doit être au moins 1');

    await type('#event-capacity', '40');
    await type('#event-start', '');
    await submit();
    expect(text()).toContain('Date de début invalide');
    http.expectNone(eventsUrl);
  });

  it('modifie un événement : formulaire prérempli à l’heure du campus', async () => {
    const { http, el, text, button, type, submit, settle } = await setup();
    button('Modifier').click();
    await settle();
    expect(text()).toContain('Modifier l’événement');
    expect(el.querySelector<HTMLInputElement>('#event-start')!.value).toBe('2026-12-01T18:00');
    expect(el.querySelector<HTMLInputElement>('#event-capacity')!.value).toBe('30');
    expect(document.activeElement).toBe(el.querySelector('#event-title'));

    await type('#event-capacity', '50');
    await submit();
    const req = http.expectOne(`${eventsUrl}/${atelier.id}`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toMatchObject({
      title: 'Atelier Arduino',
      startsAt: '2026-12-01T17:00:00.000Z',
      capacity: 50,
    });
    req.flush({ event: { ...atelier, capacity: 50 } });
    await settle();

    expect(text()).toContain('Événement modifié.');
    expect(text()).toContain('12 / 50 inscrits');
    expect(text()).toContain('Nouvel événement');
  });

  it('affiche le refus de l’API quand la capacité passe sous le nombre d’inscrits', async () => {
    const { http, text, button, type, submit, settle } = await setup();
    button('Modifier').click();
    await settle();
    await type('#event-capacity', '5');
    await submit();
    http.expectOne(`${eventsUrl}/${atelier.id}`).flush(
      { error: { code: 'CAPACITY_BELOW_REGISTRATIONS', message: "La capacité ne peut pas être inférieure au nombre d'inscrits (12)" } },
      { status: 409, statusText: 'Conflict' },
    );
    await settle();
    expect(text()).toContain("La capacité ne peut pas être inférieure au nombre d'inscrits (12)");
    expect(text()).toContain('Modifier l’événement');
  });

  it('annule un événement après confirmation : il reste visible avec le statut « Annulé »', async () => {
    const { http, el, text, button, settle } = await setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    button('Annuler l’événement').click();
    expect(confirm).toHaveBeenCalled();
    const req = http.expectOne(`${eventsUrl}/${atelier.id}/cancel`);
    expect(req.request.method).toBe('POST');
    req.flush({ event: { ...atelier, status: 'annule' } });
    await settle();

    expect(text()).toContain('Événement annulé.');
    expect(text()).toContain('Atelier Arduino');
    expect(el.querySelector('.post .badge.warn')?.textContent).toContain('Annulé');
    expect(text()).toContain('0 planifié');
    // Un événement annulé ne se modifie plus.
    expect(button('Modifier')).toBeUndefined();
  });

  it('n’annule rien si la confirmation est refusée', async () => {
    const { http, button } = await setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    button('Annuler l’événement').click();
    http.expectNone(`${eventsUrl}/${atelier.id}/cancel`);
  });

  it('US14 : déplie et replie la liste des inscrits, aussi pour un événement annulé', async () => {
    const { http, text, button, settle } = await setup([{ ...atelier, status: 'annule' }]);
    button('Voir les inscrits').click();
    await settle();
    http.expectOne(`${eventsUrl}/${atelier.id}/registrations`).flush({
      event: { ...atelier, status: 'annule', registeredCount: 1 },
      registrations: [
        {
          id: 'r1',
          registeredAt: '2026-11-12T09:00:00Z',
          student: { id: 'u1', email: 'lina@fst.utm.tn', firstName: 'Lina', lastName: 'Ben Ali' },
        },
      ],
    });
    await settle();
    expect(text()).toContain('lina@fst.utm.tn');

    button('Masquer les inscrits').click();
    await settle();
    expect(text()).not.toContain('lina@fst.utm.tn');
  });
});
