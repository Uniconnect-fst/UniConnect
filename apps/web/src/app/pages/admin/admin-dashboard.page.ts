import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdminStatsDto } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AdminNavComponent } from './admin-nav.component';

/** US23 : chiffres clés de la plateforme. */
@Component({
  selector: 'app-admin-dashboard-page',
  imports: [AdminNavComponent, RouterLink],
  template: `
    <section class="page wide">
      <header class="page-head">
        <p class="eyebrow">Administration</p>
        <h1>Tableau de bord</h1>
        <p class="muted">L’activité de la plateforme en un coup d’œil.</p>
        <app-admin-nav />
      </header>

      @if (loading()) {
        <div class="tiles" aria-hidden="true">
          @for (i of [1, 2, 3, 4]; track i) {
            <div class="skeleton card-skeleton"></div>
          }
        </div>
      } @else if (error()) {
        <p class="notice error" role="alert">Impossible de charger les chiffres. Réessayez dans un instant.</p>
        <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
      } @else if (stats(); as s) {
        <div class="tiles">
          <a class="tile" routerLink="/administration/comptes">
            <span class="tile-value">{{ s.users }}</span>
            <span class="tile-label">{{ s.users > 1 ? 'Utilisateurs' : 'Utilisateur' }}</span>
            <span class="tile-link">Gérer les comptes</span>
          </a>
          <a class="tile" routerLink="/administration/clubs">
            <span class="tile-value">{{ s.activeClubs }}</span>
            <span class="tile-label">{{ s.activeClubs > 1 ? 'Clubs actifs' : 'Club actif' }}</span>
            <span class="tile-link">Gérer les clubs</span>
          </a>
          <a class="tile" routerLink="/evenements">
            <span class="tile-value">{{ s.upcomingEvents }}</span>
            <span class="tile-label">{{ s.upcomingEvents > 1 ? 'Événements à venir' : 'Événement à venir' }}</span>
            <span class="tile-link">Voir l’agenda</span>
          </a>
          <a class="tile" [class.alert]="s.openReports > 0" routerLink="/administration/signalements">
            <span class="tile-value">{{ s.openReports }}</span>
            <span class="tile-label">{{ s.openReports > 1 ? 'Signalements ouverts' : 'Signalement ouvert' }}</span>
            <span class="tile-link">{{ s.openReports > 0 ? 'À traiter' : 'Rien en attente' }}</span>
          </a>
        </div>
      }
    </section>
  `,
})
export class AdminDashboardPage {
  private readonly http = inject(HttpClient);
  protected readonly stats = signal<AdminStatsDto | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    try {
      this.stats.set((await firstValueFrom(this.http.get<{ stats: AdminStatsDto }>(`${environment.apiUrl}/admin/stats`))).stats);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }
}
