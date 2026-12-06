import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AdminDashboardPage } from './admin-dashboard.page';

describe('AdminDashboardPage (US23)', () => {
  const url = `${environment.apiUrl}/admin/stats`;

  async function setup(stats: object | 500) {
    TestBed.configureTestingModule({
      imports: [AdminDashboardPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(AdminDashboardPage);
    const http = TestBed.inject(HttpTestingController);
    const req = http.expectOne(url);
    if (stats === 500) req.flush({}, { status: 500, statusText: 'Server Error' });
    else req.flush({ stats });
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { el, text: () => el.textContent ?? '' };
  }

  it('affiche les quatre chiffres clés avec leur lien', async () => {
    const { el, text } = await setup({ users: 48, activeClubs: 8, upcomingEvents: 12, openReports: 3 });
    const tiles = [...el.querySelectorAll('.tile')].map((t) => [...t.children].map((c) => c.textContent?.trim()).join(' '));
    expect(tiles).toEqual([
      '48 Utilisateurs Gérer les comptes',
      '8 Clubs actifs Gérer les clubs',
      '12 Événements à venir Voir l’agenda',
      '3 Signalements ouverts À traiter',
    ]);
    expect(el.querySelector('.tile.alert')).not.toBeNull();
    expect(text()).toContain('Tableau de bord');
  });

  it('accorde les libellés au singulier et signale l’absence de signalement', async () => {
    const { el } = await setup({ users: 1, activeClubs: 1, upcomingEvents: 1, openReports: 0 });
    const labels = [...el.querySelectorAll('.tile-label')].map((l) => l.textContent?.trim());
    expect(labels).toEqual(['Utilisateur', 'Club actif', 'Événement à venir', 'Signalement ouvert']);
    expect(el.querySelector('.tile.alert')).toBeNull();
    expect(el.textContent).toContain('Rien en attente');
  });

  it('message d’erreur et nouvel essai si l’API échoue', async () => {
    const { text } = await setup(500);
    expect(text()).toContain('Impossible de charger les chiffres');
  });
});
