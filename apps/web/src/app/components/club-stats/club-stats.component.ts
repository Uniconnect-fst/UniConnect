import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import type { ClubStatsDto } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage, formatDateTime } from '../../core/format';

const monthLabel = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** « 2026-11 » -> « novembre 2026 ». */
export const formatMonth = (month: string): string => monthLabel.format(new Date(`${month}-01T00:00:00Z`));

/** US28 : statistiques du club (évolution des membres, taux de remplissage des événements). Réservé aux responsables. */
@Component({
  selector: 'app-club-stats',
  template: `
    <section class="card stack" aria-labelledby="stats-title">
      <div class="section-head">
        <h2 id="stats-title">Statistiques du club</h2>
      </div>

      @if (loading()) {
        <p class="hint">Chargement des statistiques…</p>
      } @else if (loadError()) {
        <p class="notice error" role="alert">{{ loadError() }}</p>
        <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
      } @else if (stats(); as s) {
        <dl class="stats">
          <div class="stat"><dt>Membres</dt><dd>{{ s.memberCount }}</dd></div>
          <div class="stat"><dt>Demandes en attente</dt><dd>{{ s.pendingRequests }}</dd></div>
          <div class="stat"><dt>Annonces</dt><dd>{{ s.postCount }}</dd></div>
          <div class="stat"><dt>Événements à venir</dt><dd>{{ s.upcomingEventCount }}</dd></div>
          <div class="stat"><dt>Inscriptions</dt><dd>{{ s.totalRegistrations }}</dd></div>
          <div class="stat">
            <dt>Remplissage moyen</dt>
            <dd>{{ s.averageFillRate === null ? '—' : s.averageFillRate + ' %' }}</dd>
          </div>
        </dl>

        <div class="stack">
          <h3>Évolution des membres</h3>
          <p class="hint">Membres actuels, selon leur mois d’arrivée dans le club.</p>
          <ul class="bars">
            @for (p of s.memberGrowth; track p.month) {
              <li class="bar-row">
                <span class="bar-label">{{ month(p.month) }}</span>
                <progress
                  [value]="p.totalMembers"
                  [max]="maxMembers()"
                  [attr.aria-label]="p.totalMembers + ' membres à la fin de ' + month(p.month)"
                ></progress>
                <span class="bar-value">
                  {{ p.totalMembers }}
                  @if (p.newMembers > 0) {
                    <small class="muted">(+{{ p.newMembers }})</small>
                  }
                </span>
              </li>
            }
          </ul>
        </div>

        <div class="stack">
          <h3>Remplissage des événements</h3>
          <ul class="bars">
            @for (e of s.events; track e.id) {
              <li class="bar-row">
                <span class="bar-label">
                  {{ e.title }}
                  <small class="muted">{{ date(e.startsAt) }}</small>
                </span>
                <progress
                  [value]="e.fillRate"
                  max="100"
                  [attr.aria-label]="'Taux de remplissage de ' + e.title + ' : ' + e.fillRate + ' %'"
                ></progress>
                <span class="bar-value">{{ e.registeredCount }} / {{ e.capacity }} · {{ e.fillRate }} %</span>
              </li>
            } @empty {
              <li class="none">Aucun événement pour le moment : le taux de remplissage apparaîtra ici.</li>
            }
          </ul>
        </div>
      }
    </section>
  `,
})
export class ClubStatsComponent {
  private readonly http = inject(HttpClient);
  readonly clubId = input.required<string>();
  /** Incrémenté par la page quand les chiffres ont pu changer (demande acceptée…). */
  readonly refresh = input(0);

  protected readonly stats = signal<ClubStatsDto | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly maxMembers = computed(() => Math.max(1, ...(this.stats()?.memberGrowth ?? []).map((p) => p.totalMembers)));
  protected readonly month = formatMonth;
  protected readonly date = formatDateTime;

  private lastLoad = 0;

  constructor() {
    effect(() => {
      this.clubId();
      this.refresh();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const load = ++this.lastLoad;
    this.loading.set(this.stats() === null);
    this.loadError.set(null);
    try {
      const res = await firstValueFrom(
        this.http.get<{ stats: ClubStatsDto }>(`${environment.apiUrl}/manage/clubs/${this.clubId()}/stats`),
      );
      if (load === this.lastLoad) this.stats.set(res.stats);
    } catch (e) {
      if (load === this.lastLoad) this.loadError.set(apiErrorMessage(e, 'Impossible de charger les statistiques.'));
    } finally {
      if (load === this.lastLoad) this.loading.set(false);
    }
  }
}
