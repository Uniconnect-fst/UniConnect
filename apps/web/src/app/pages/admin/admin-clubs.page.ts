import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CLUB_CATEGORY_LABELS, can, normalizeSearch, type ClubCardDto } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/format';
import { AuthService } from '../../core/services/auth.service';
import { AdminNavComponent } from './admin-nav.component';

/** US18 : désactiver ou réactiver un club (rien n'est supprimé) ; US20 : un enseignant supervise les clubs officiels. */
@Component({
  selector: 'app-admin-clubs-page',
  imports: [AdminNavComponent, RouterLink],
  template: `
    <section class="page wide">
      <header class="page-head">
        <p class="eyebrow">{{ teacher() ? 'Espace enseignant' : 'Administration' }}</p>
        <h1>{{ teacher() ? 'Clubs officiels' : 'Clubs' }}</h1>
        <p class="muted">Un club désactivé disparaît de l’annuaire et de l’agenda ; sa réactivation retrouve toutes ses données.</p>
        <app-admin-nav />
      </header>

      <div class="field narrow">
        <label for="club-filter">Filtrer par nom</label>
        <input id="club-filter" type="search" placeholder="Nom d’un club" [value]="filter()" (input)="filter.set($any($event.target).value)" />
      </div>

      @if (notice(); as n) {
        <p class="notice" [class.success]="n.kind === 'success'" [class.error]="n.kind === 'error'" role="status">{{ n.text }}</p>
      }

      @if (loading()) {
        <div class="stack" aria-hidden="true">
          <div class="skeleton row-skeleton"></div>
          <div class="skeleton row-skeleton"></div>
        </div>
      } @else if (error()) {
        <p class="notice error" role="alert">Impossible de charger les clubs.</p>
        <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
      } @else if (shown().length === 0) {
        <div class="card empty"><p><strong>{{ clubs().length === 0 && teacher() ? 'Aucun club officiel pour le moment' : 'Aucun club ne correspond' }}</strong></p></div>
      } @else {
        <ul class="admin-rows">
          @for (c of shown(); track c.id) {
            <li class="admin-row" [class.is-off]="!c.isActive">
              <div class="admin-row-main">
                @if (c.isActive || !teacher()) {
                  <a class="agenda-title" [routerLink]="['/clubs', c.slug]">{{ c.name }}</a>
                } @else {
                  <!-- La page d'un club désactivé n'est visible que des administrateurs (US04). -->
                  <span class="agenda-title">{{ c.name }}</span>
                }
                <small class="muted">
                  {{ categoryLabels[c.category] }} · {{ c.memberCount }} {{ c.memberCount > 1 ? 'membres' : 'membre' }}
                  @if (c.isOfficial) {
                    · Club officiel
                  }
                </small>
              </div>
              @if (!c.isActive) {
                <span class="badge warn">Désactivé</span>
              }
              <div class="admin-row-actions">
                @if (confirmId() === c.id) {
                  <span class="hint">Retirer « {{ c.name }} » de l’annuaire ?</span>
                  <button type="button" class="btn danger-solid small" [disabled]="busyId() !== null" (click)="toggle(c)">
                    {{ busyId() === c.id ? 'Enregistrement…' : 'Oui, désactiver' }}
                  </button>
                  <button type="button" class="btn ghost small" (click)="confirmId.set(null)">Annuler</button>
                } @else if (c.isActive) {
                  <button type="button" class="btn ghost small" [disabled]="busyId() !== null" (click)="confirmId.set(c.id)">Désactiver</button>
                } @else {
                  <button type="button" class="btn primary small" [disabled]="busyId() !== null" (click)="toggle(c)">
                    {{ busyId() === c.id ? 'Enregistrement…' : 'Réactiver' }}
                  </button>
                }
              </div>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class AdminClubsPage {
  private readonly http = inject(HttpClient);
  protected readonly categoryLabels = CLUB_CATEGORY_LABELS;

  /** US20 : un enseignant ne voit et ne crée que des clubs officiels. */
  private readonly auth = inject(AuthService);
  protected readonly teacher = computed(() => can(this.auth.user(), 'nav:clubs-officiels'));

  protected readonly clubs = signal<ClubCardDto[]>([]);
  protected readonly filter = signal('');
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly busyId = signal<string | null>(null);
  protected readonly confirmId = signal<string | null>(null);
  protected readonly notice = signal<{ kind: 'success' | 'error'; text: string } | null>(null);

  protected readonly shown = computed(() => {
    const needle = normalizeSearch(this.filter());
    return this.clubs().filter((c) => !needle || normalizeSearch(c.name).includes(needle));
  });

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    try {
      // Clubs désactivés compris ; seulement les officiels pour un enseignant.
      this.clubs.set((await firstValueFrom(this.http.get<{ clubs: ClubCardDto[] }>(`${environment.apiUrl}/admin/clubs`))).clubs);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  protected async toggle(club: ClubCardDto): Promise<void> {
    if (this.busyId()) return;
    const isActive = !club.isActive;
    this.busyId.set(club.id);
    this.notice.set(null);
    try {
      await firstValueFrom(this.http.patch(`${environment.apiUrl}/admin/clubs/${club.id}/status`, { isActive }));
      this.clubs.update((list) => list.map((c) => (c.id === club.id ? { ...c, isActive } : c)));
      this.notice.set({
        kind: 'success',
        text: isActive ? `« ${club.name} » est de nouveau visible.` : `« ${club.name} » est désactivé : il n’apparaît plus dans l’annuaire ni dans l’agenda.`,
      });
    } catch (e) {
      this.notice.set({ kind: 'error', text: apiErrorMessage(e, 'Le changement n’a pas pu être enregistré.') });
    } finally {
      this.busyId.set(null);
      this.confirmId.set(null);
    }
  }
}
