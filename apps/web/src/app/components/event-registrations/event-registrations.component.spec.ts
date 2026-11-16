import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { EventDto, EventRegistrationsDto } from '@uniconnect/shared';
import { environment } from '../../../environments/environment';
import { EventRegistrationsComponent } from './event-registrations.component';

describe('EventRegistrationsComponent (US14)', () => {
  const clubId = '6f1c2a3b-4d5e-4f60-8a71-92b3c4d5e6f7';
  const eventId = 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e';
  const url = `${environment.apiUrl}/manage/clubs/${clubId}/events/${eventId}/registrations`;
  const event = { id: eventId, clubId, title: 'Atelier Arduino', capacity: 2, registeredCount: 2 } as EventDto;
  const student = (firstName: string, lastName: string, email: string) => ({ id: email, email, firstName, lastName });

  async function setup() {
    TestBed.configureTestingModule({
      imports: [EventRegistrationsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(EventRegistrationsComponent);
    fixture.componentRef.setInput('clubId', clubId);
    fixture.componentRef.setInput('eventId', eventId);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const text = () => (el.textContent ?? '').replace(/\s+/g, ' ');
    return { http, el, settle, text };
  }

  it('nom et e-mail des inscrits, nombre total / capacité', async () => {
    const { http, el, settle, text } = await setup();
    const body: EventRegistrationsDto = {
      event,
      registrations: [
        { id: 'r1', registeredAt: '2026-11-12T09:00:00Z', student: student('Lina', 'Ben Ali', 'lina@fst.utm.tn') },
        { id: 'r2', registeredAt: '2026-11-13T15:30:00Z', student: student('Sami', 'Zouari', 'sami@fst.utm.tn') },
      ],
    };
    http.expectOne(url).flush(body);
    await settle();

    expect(text()).toContain('2 / 2 inscrits');
    expect(text()).toContain('Complet');
    expect([...el.querySelectorAll('.member strong')].map((s) => s.textContent?.trim())).toEqual([
      'Lina Ben Ali',
      'Sami Zouari',
    ]);
    expect(el.querySelector('a')?.getAttribute('href')).toBe('mailto:lina@fst.utm.tn');
    // Heure du campus (UTC+1).
    expect(text()).toContain('Inscrit le 12 novembre 2026 à 10:00');
  });

  it('aucun inscrit', async () => {
    const { http, settle, text } = await setup();
    http.expectOne(url).flush({ event: { ...event, registeredCount: 0 }, registrations: [] });
    await settle();
    expect(text()).toContain('0 / 2 inscrit');
    expect(text()).toContain('Aucun inscrit pour le moment.');
    expect(text()).not.toContain('Complet');
  });

  it('affiche l’erreur de l’API et permet de réessayer', async () => {
    const { http, el, settle, text } = await setup();
    http
      .expectOne(url)
      .flush({ error: { code: 'NOT_FOUND', message: 'Événement introuvable' } }, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(text()).toContain('Événement introuvable');

    el.querySelector<HTMLButtonElement>('button')!.click();
    http.expectOne(url).flush({ event, registrations: [] });
    await settle();
    expect(text()).toContain('Aucun inscrit pour le moment.');
  });
});
