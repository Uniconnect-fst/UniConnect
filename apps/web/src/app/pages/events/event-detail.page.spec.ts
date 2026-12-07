import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { AgendaEventDto } from '@uniconnect/shared';
import { vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { EventDetailPage } from './event-detail.page';

describe('EventDetailPage', () => {
  const atelier: AgendaEventDto = {
    id: 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
    clubId: 'c1',
    club: { id: 'c1', slug: 'club-robotique', name: 'Club Robotique' },
    title: 'Atelier Arduino',
    description: 'Initiation pour débutants.',
    location: 'Salle B12',
    startsAt: '2026-12-01T17:00:00+00:00',
    endsAt: '2026-12-01T19:00:00+00:00',
    registrationDeadline: '2026-11-30T22:00:00+00:00',
    capacity: 30,
    registeredCount: 28,
    status: 'planifie',
    visibility: 'public',
    isHidden: false,
    createdAt: '2026-11-10T09:00:00Z',
    updatedAt: '2026-11-10T09:00:00Z',
  };
  const eventUrl = `${environment.apiUrl}/events/${atelier.id}`;
  const registrationUrl = `${eventUrl}/registration`;
  const account = (role: string) => ({
    id: 'u1', email: 'nour@fst.utm.tn', firstName: 'Nour', lastName: 'B', status: 'actif', role, managedClubIds: [],
  });

  beforeEach(() => {
    // Inscriptions ouvertes : dix jours avant la date limite.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  async function setup(user: unknown = null) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'evenements/:eventId', component: EventDetailPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(AuthService).user.set(user as never);
    const harness = await RouterTestingHarness.create(`/evenements/${atelier.id}`);
    const http = TestBed.inject(HttpTestingController);
    const settle = async () => {
      await harness.fixture.whenStable();
      harness.detectChanges();
    };
    const el = harness.routeNativeElement as HTMLElement;
    const text = () => (el.textContent ?? '').replace(/\s+/g, ' ');
    const button = (label: string) =>
      [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === label);
    /** Répond au chargement du détail. */
    const loaded = async (event: Partial<AgendaEventDto> = {}, isRegistered = false, waitlistPosition: number | null = null) => {
      http.expectOne(eventUrl).flush({ event: { ...atelier, ...event }, isRegistered, waitlistPosition });
      await settle();
    };
    return { http, el, text, button, loaded, settle };
  }

  describe('US05 - détail', () => {
    it('affiche date, lieu, club organisateur, places restantes et date limite d’inscription', async () => {
      const { el, text, loaded } = await setup();
      await loaded();

      expect(el.querySelector('h1')!.textContent).toContain('Atelier Arduino');
      expect(text()).toContain('mardi 1 décembre 2026 à 18:00');
      expect(text()).toContain('mardi 1 décembre 2026 à 20:00');
      expect(text()).toContain('Salle B12');
      expect(text()).toContain('Club Robotique');
      expect(text()).toContain('2 places restantes sur 30');
      expect(text()).toContain('lundi 30 novembre 2026 à 23:00');
      expect(text()).toContain('Initiation pour débutants.');
      expect(el.querySelector<HTMLAnchorElement>('.back')!.getAttribute('href')).toBe('/evenements');
    });

    it('événement inconnu ou réservé aux membres : message « introuvable »', async () => {
      const { http, text, settle } = await setup();
      http.expectOne(eventUrl).flush(
        { error: { code: 'NOT_FOUND', message: 'Événement introuvable' } },
        { status: 404, statusText: 'Not Found' },
      );
      await settle();
      expect(text()).toContain('Événement introuvable');
    });

    it('erreur du service : message et bouton « Réessayer »', async () => {
      const { http, text, settle } = await setup();
      http.expectOne(eventUrl).flush(null, { status: 500, statusText: 'Server Error' });
      await settle();
      expect(text()).toContain('Impossible de charger l’événement');
      expect(text()).toContain('Réessayer');
    });
  });

  describe('US21 - signalement', () => {
    it('visiteur : pas de bouton « Signaler »', async () => {
      const { button, loaded } = await setup();
      await loaded();
      expect(button('Signaler')).toBeUndefined();
    });

    it('utilisateur connecté : signale cet événement', async () => {
      const { http, el, text, button, loaded, settle } = await setup(account('enseignant'));
      await loaded();
      button('Signaler')!.click();
      await settle();
      el.querySelector<HTMLInputElement>('.report-form input[value="spam"]')!.dispatchEvent(new Event('change'));
      button('Envoyer le signalement')!.click();

      const req = http.expectOne(`${environment.apiUrl}/reports`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toMatchObject({ targetType: 'event', targetId: atelier.id, reason: 'spam' });
      req.flush({});
      await settle();
      expect(text()).toContain('votre signalement a été transmis');
    });
  });

  describe('US12 - inscription', () => {
    it('visiteur : invité à se connecter, pas de bouton d’inscription', async () => {
      const { el, text, button, loaded } = await setup();
      await loaded();
      expect(text()).toContain('Connectez-vous avec un compte étudiant');
      expect(el.querySelector('a[href="/connexion"]')).not.toBeNull();
      expect(button('S’inscrire')).toBeUndefined();
    });

    it('un étudiant s’inscrit : confirmation et places restantes mises à jour', async () => {
      const { http, text, button, loaded, settle } = await setup(account('etudiant'));
      await loaded();
      button('S’inscrire')!.click();
      const req = http.expectOne(registrationUrl);
      expect(req.request.method).toBe('POST');
      req.flush({ event: { ...atelier, registeredCount: 29 }, isRegistered: true });
      await settle();

      expect(text()).toContain('Inscription enregistrée');
      expect(text()).toContain('Vous êtes inscrit à cet événement.');
      expect(text()).toContain('1 place restante sur 30');
      expect(button('S’inscrire')).toBeUndefined();
      expect(button('Se désinscrire')).toBeDefined();
    });

    it('un étudiant inscrit se désinscrit : la place est libérée', async () => {
      const { http, text, button, loaded, settle } = await setup(account('etudiant'));
      await loaded({ registeredCount: 29 }, true);
      button('Se désinscrire')!.click();
      const req = http.expectOne(registrationUrl);
      expect(req.request.method).toBe('DELETE');
      req.flush({ event: atelier, isRegistered: false });
      await settle();

      expect(text()).toContain('Vous êtes désinscrit de cet événement.');
      expect(text()).toContain('2 places restantes sur 30');
      expect(button('S’inscrire')).toBeDefined();
    });

    it('pas d’inscription si l’événement est complet, annulé ou si la date limite est passée', async () => {
      const cases: [Partial<AgendaEventDto>, string][] = [
        [{ registeredCount: 30 }, 'Cet événement est complet.'],
        [{ status: 'annule' }, 'l’événement est annulé'],
        [{ registrationDeadline: '2026-11-19T22:00:00+00:00' }, 'La date limite d’inscription est passée.'],
      ];
      for (const [event, message] of cases) {
        TestBed.resetTestingModule();
        const { text, button, loaded } = await setup(account('etudiant'));
        await loaded(event);
        expect(text()).toContain(message);
        expect(button('S’inscrire')).toBeUndefined();
      }
    });

    it('un inscrit peut encore se désinscrire après la date limite, mais plus après le début', async () => {
      vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
      const before = await setup(account('etudiant'));
      await before.loaded({}, true);
      expect(before.button('Se désinscrire')).toBeDefined();

      TestBed.resetTestingModule();
      vi.setSystemTime(new Date('2026-12-01T17:30:00Z'));
      const after = await setup(account('etudiant'));
      await after.loaded({}, true);
      expect(after.text()).toContain('la désinscription n’est plus possible');
      expect(after.button('Se désinscrire')).toBeUndefined();
    });

    it('refus de l’API (dernière place prise entre-temps) : message affiché et détail rechargé', async () => {
      const { http, text, button, loaded, settle } = await setup(account('etudiant'));
      await loaded();
      button('S’inscrire')!.click();
      http.expectOne(registrationUrl).flush(
        { error: { code: 'EVENT_FULL', message: 'Cet événement est complet' } },
        { status: 409, statusText: 'Conflict' },
      );
      await settle();
      await loaded({ registeredCount: 30 });

      expect(text()).toContain('Cet événement est complet');
      expect(text()).toContain('Complet');
      expect(button('S’inscrire')).toBeUndefined();
    });

    it('réservé aux étudiants : un administrateur ne voit pas le bouton', async () => {
      const { text, button, loaded } = await setup(account('administrateur'));
      await loaded();
      expect(text()).toContain('réservée aux étudiants');
      expect(button('S’inscrire')).toBeUndefined();
    });
  });

  describe('US27 - liste d’attente', () => {
    const waitlistUrl = `${eventUrl}/waitlist`;
    const full = { registeredCount: 30 };

    it('événement complet : l’étudiant peut rejoindre la liste d’attente, pas s’inscrire', async () => {
      const { text, button, loaded } = await setup(account('etudiant'));
      await loaded(full);
      expect(text()).toContain('Cet événement est complet.');
      expect(button('Rejoindre la liste d’attente')).toBeDefined();
      expect(button('S’inscrire')).toBeUndefined();
    });

    it('places restantes : pas de liste d’attente, l’inscription directe reste proposée', async () => {
      const { button, loaded } = await setup(account('etudiant'));
      await loaded();
      expect(button('Rejoindre la liste d’attente')).toBeUndefined();
      expect(button('S’inscrire')).toBeDefined();
    });

    it('rejoindre la liste : confirmation et rang affichés', async () => {
      const { http, text, button, loaded, settle } = await setup(account('etudiant'));
      await loaded(full);
      button('Rejoindre la liste d’attente')!.click();
      const req = http.expectOne(waitlistUrl);
      expect(req.request.method).toBe('POST');
      req.flush({ event: { ...atelier, ...full }, isRegistered: false, waitlistPosition: 2 });
      await settle();

      expect(text()).toContain('Vous êtes dans la liste d’attente : une place vous sera attribuée');
      expect(text()).toContain('Vous êtes dans la liste d’attente (position 2)');
      expect(button('Rejoindre la liste d’attente')).toBeUndefined();
      expect(button('Quitter la liste d’attente')).toBeDefined();
    });

    it('un étudiant en attente quitte la liste et peut la rejoindre à nouveau', async () => {
      const { http, text, button, loaded, settle } = await setup(account('etudiant'));
      await loaded(full, false, 1);
      button('Quitter la liste d’attente')!.click();
      const req = http.expectOne(waitlistUrl);
      expect(req.request.method).toBe('DELETE');
      req.flush({ event: { ...atelier, ...full }, isRegistered: false, waitlistPosition: null });
      await settle();

      expect(text()).toContain('Vous avez quitté la liste d’attente.');
      expect(button('Rejoindre la liste d’attente')).toBeDefined();
    });

    it('promu à une désinscription : le détail rechargé montre l’inscription', async () => {
      const { text, button, loaded } = await setup(account('etudiant'));
      await loaded(full, true, null);
      expect(text()).toContain('Vous êtes inscrit à cet événement.');
      expect(button('Quitter la liste d’attente')).toBeUndefined();
    });

    it('refus de l’API (des places se sont libérées) : message affiché et détail rechargé', async () => {
      const { http, text, button, loaded, settle } = await setup(account('etudiant'));
      await loaded(full);
      button('Rejoindre la liste d’attente')!.click();
      http.expectOne(waitlistUrl).flush(
        { error: { code: 'EVENT_NOT_FULL', message: 'Il reste des places : inscrivez-vous directement' } },
        { status: 409, statusText: 'Conflict' },
      );
      await settle();
      await loaded({ registeredCount: 29 });
      await settle(); // le rechargement terminé, le bouton n'est plus « Enregistrement… »

      expect(text()).toContain('Il reste des places : inscrivez-vous directement');
      expect(button('S’inscrire')).toBeDefined();
    });

    it('visiteur : invité à se connecter, pas de bouton de liste d’attente', async () => {
      const { text, button, loaded } = await setup();
      await loaded(full);
      expect(text()).toContain('Connectez-vous avec un compte étudiant');
      expect(button('Rejoindre la liste d’attente')).toBeUndefined();
    });

    it('un étudiant en attente ne peut plus quitter la liste une fois l’événement commencé', async () => {
      vi.setSystemTime(new Date('2026-12-01T17:30:00Z'));
      const { text, button, loaded } = await setup(account('etudiant'));
      await loaded(full, false, 1);
      expect(text()).toContain('position 1');
      expect(button('Quitter la liste d’attente')).toBeUndefined();
    });
  });

  describe('US26 - ajouter à l’agenda', () => {
    it('télécharge un fichier .ics de l’événement', async () => {
      const created: Blob[] = [];
      vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
        created.push(blob as Blob);
        return 'blob:ics';
      });
      const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
      const downloads: string[] = [];
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });

      const { button, loaded } = await setup();
      await loaded();
      button('Ajouter à l’agenda')!.click();

      expect(downloads).toEqual(['atelier-arduino.ics']);
      expect(created).toHaveLength(1);
      expect(created[0]!.type).toContain('text/calendar');
      const ics = await created[0]!.text();
      expect(ics).toContain('BEGIN:VEVENT');
      expect(ics).toContain('SUMMARY:Atelier Arduino');
      expect(ics).toContain('DTSTART:20261201T170000Z');
      expect(ics).toContain('LOCATION:Salle B12');
      expect(revoke).toHaveBeenCalledWith('blob:ics');
      vi.restoreAllMocks();
    });

    it('proposé aux visiteurs comme aux étudiants, mais pas pour un événement annulé', async () => {
      const visitor = await setup();
      await visitor.loaded();
      expect(visitor.button('Ajouter à l’agenda')).toBeDefined();

      TestBed.resetTestingModule();
      const student = await setup(account('etudiant'));
      await student.loaded();
      expect(student.button('Ajouter à l’agenda')).toBeDefined();

      TestBed.resetTestingModule();
      const cancelled = await setup(account('etudiant'));
      await cancelled.loaded({ status: 'annule' });
      expect(cancelled.button('Ajouter à l’agenda')).toBeUndefined();
    });
  });
});
