import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { AgendaEventDto } from '@uniconnect/shared';
import { environment } from '../../../environments/environment';
import { EventDetailPage } from './event-detail.page';

describe('EventDetailPage (US05)', () => {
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

  async function setup(id = atelier.id) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'evenements/:eventId', component: EventDetailPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const harness = await RouterTestingHarness.create(`/evenements/${id}`);
    const http = TestBed.inject(HttpTestingController);
    const settle = async () => {
      await harness.fixture.whenStable();
      harness.detectChanges();
    };
    const el = harness.routeNativeElement as HTMLElement;
    const text = () => (el.textContent ?? '').replace(/\s+/g, ' ');
    return { http, harness, router: TestBed.inject(Router), el, text, settle };
  }

  it('affiche date, lieu, club organisateur, places restantes et date limite d’inscription', async () => {
    const { http, el, text, settle } = await setup();
    http.expectOne(eventUrl).flush({ event: atelier });
    await settle();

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

  it('signale un événement complet ou annulé', async () => {
    const { http, text, settle } = await setup();
    http.expectOne(eventUrl).flush({ event: { ...atelier, registeredCount: 30, status: 'annule' } });
    await settle();
    expect(text()).toContain('Complet');
    expect(text()).toContain('Cet événement a été annulé');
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
