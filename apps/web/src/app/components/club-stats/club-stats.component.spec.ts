import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { ClubStatsDto } from '@uniconnect/shared';
import { environment } from '../../../environments/environment';
import { ClubStatsComponent, formatMonth } from './club-stats.component';

describe('ClubStatsComponent (US28)', () => {
  const clubId = '6f1c2a3b-4d5e-4f60-8a71-92b3c4d5e6f7';
  const url = `${environment.apiUrl}/manage/clubs/${clubId}/stats`;
  const stats: ClubStatsDto = {
    memberCount: 12,
    pendingRequests: 3,
    postCount: 5,
    upcomingEventCount: 2,
    eventCount: 4,
    totalRegistrations: 40,
    averageFillRate: 75,
    memberGrowth: [
      { month: '2026-07', newMembers: 0, totalMembers: 6 },
      { month: '2026-08', newMembers: 0, totalMembers: 6 },
      { month: '2026-09', newMembers: 3, totalMembers: 9 },
      { month: '2026-10', newMembers: 0, totalMembers: 9 },
      { month: '2026-11', newMembers: 1, totalMembers: 10 },
      { month: '2026-12', newMembers: 2, totalMembers: 12 },
    ],
    events: [
      { id: 'e2', title: 'Atelier Arduino', startsAt: '2026-12-01T17:00:00Z', capacity: 20, registeredCount: 10, fillRate: 50 },
      { id: 'e1', title: 'Hackathon', startsAt: '2026-11-10T08:00:00Z', capacity: 30, registeredCount: 30, fillRate: 100 },
    ],
  };

  async function setup() {
    TestBed.configureTestingModule({
      imports: [ClubStatsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ClubStatsComponent);
    fixture.componentRef.setInput('clubId', clubId);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const text = () => (el.textContent ?? '').replace(/\s+/g, ' ');
    return { fixture, http, el, settle, text };
  }

  it('formatMonth : mois en toutes lettres', () => {
    expect(formatMonth('2026-11')).toBe('novembre 2026');
    expect(formatMonth('2026-12')).toBe('décembre 2026');
  });

  it('affiche les indicateurs du club', async () => {
    const { http, el, settle, text } = await setup();
    http.expectOne(url).flush({ stats });
    await settle();

    const kpis = Object.fromEntries(
      [...el.querySelectorAll('.stat')].map((s) => [s.querySelector('dt')!.textContent!.trim(), s.querySelector('dd')!.textContent!.trim()]),
    );
    expect(kpis).toEqual({
      Membres: '12',
      'Demandes en attente': '3',
      Annonces: '5',
      'Événements à venir': '2',
      Inscriptions: '40',
      'Remplissage moyen': '75 %',
    });
    expect(text()).toContain('Statistiques du club');
  });

  it('évolution des membres : six mois, total cumulé et nouveaux membres', async () => {
    const { http, el, settle, text } = await setup();
    http.expectOne(url).flush({ stats });
    await settle();

    expect(text()).toContain('Évolution des membres');
    const rows = [...el.querySelectorAll('div.stack')].find((s) => s.querySelector('h3')?.textContent?.includes('Évolution'))!;
    const bars = [...rows.querySelectorAll('progress')];
    expect(bars).toHaveLength(6);
    expect(bars.map((b) => b.value)).toEqual([6, 6, 9, 9, 10, 12]);
    // Échelle commune : la barre la plus pleine correspond au plus grand effectif.
    expect(new Set(bars.map((b) => b.max))).toEqual(new Set([12]));
    expect(rows.textContent).toContain('décembre 2026');
    expect(rows.textContent).toContain('(+2)');
    expect(rows.querySelectorAll('.bar-row')[0]!.textContent).not.toContain('(+');
  });

  it('taux de remplissage des événements : barre, places prises et pourcentage', async () => {
    const { http, el, settle, text } = await setup();
    http.expectOne(url).flush({ stats });
    await settle();

    const section = [...el.querySelectorAll('div.stack')].find((s) => s.querySelector('h3')?.textContent?.includes('Remplissage'))!;
    expect([...section.querySelectorAll('progress')].map((b) => b.value)).toEqual([50, 100]);
    expect(text()).toContain('10 / 20 · 50 %');
    expect(text()).toContain('30 / 30 · 100 %');
    expect(text()).toContain('Hackathon');
    expect(section.querySelector('progress')!.getAttribute('aria-label')).toBe(
      'Taux de remplissage de Atelier Arduino : 50 %',
    );
  });

  it('club sans événement : tiret pour le remplissage moyen et message d’attente', async () => {
    const { http, el, settle, text } = await setup();
    http.expectOne(url).flush({ stats: { ...stats, eventCount: 0, averageFillRate: null, events: [] } });
    await settle();

    expect(el.querySelectorAll('.stat dd')[5]!.textContent!.trim()).toBe('—');
    expect(text()).toContain('Aucun événement pour le moment');
  });

  it('affiche l’erreur de l’API et permet de réessayer', async () => {
    const { http, el, settle, text } = await setup();
    http
      .expectOne(url)
      .flush({ error: { code: 'FORBIDDEN', message: 'Accès refusé' } }, { status: 403, statusText: 'Forbidden' });
    await settle();
    expect(text()).toContain('Accès refusé');

    el.querySelector<HTMLButtonElement>('button')!.click();
    http.expectOne(url).flush({ stats });
    await settle();
    expect(text()).toContain('Évolution des membres');
  });

  it('se recharge quand la page signale un changement (demande acceptée)', async () => {
    const { fixture, http, settle, text } = await setup();
    http.expectOne(url).flush({ stats });
    await settle();

    fixture.componentRef.setInput('refresh', 1);
    fixture.detectChanges();
    http.expectOne(url).flush({ stats: { ...stats, memberCount: 13 } });
    await settle();
    expect(text()).toContain('13');
  });
});
