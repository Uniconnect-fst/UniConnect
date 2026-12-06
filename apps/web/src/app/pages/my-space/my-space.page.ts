import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CLUB_CATEGORY_LABELS,
  MEMBERSHIP_ROLE_LABELS,
  MEMBERSHIP_STATUS_LABELS,
  type MyMembershipDto,
  type MySpaceDto,
} from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EventListComponent } from '../../components/event-list/event-list.component';
import { apiErrorMessage, formatDate } from '../../core/format';
import { AuthService } from '../../core/services/auth.service';

/** US13 : espace personnel — mes clubs, mes demandes d'adhésion (avec statut), mes événements à venir. */
@Component({
  selector: 'app-my-space-page',
  imports: [RouterLink, EventListComponent],
  template: `
    <section class="page">
      <header class="page-head">
        <p class="eyebrow">Mon espace</p>
        <h1>{{ auth.user()?.firstName || 'Mon espace' }}, voici votre activité</h1>
        <p class="muted">Vos clubs, vos demandes d’adhésion et vos prochains événements.</p>
        <div class="actions"><a routerLink="/mon-profil" class="btn ghost small">Modifier mon profil</a></div>
      </header>

      @if (loading()) {
        <div class="stack" aria-hidden="true">
          <div class="skeleton row-skeleton"></div>
          <div class="skeleton row-skeleton"></div>
          <div class="skeleton row-skeleton"></div>
        </div>
      } @else if (error()) {
        <p class="notice error" role="alert">Impossible de charger votre espace. Réessayez dans un instant.</p>
        <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
      } @else if (space(); as s) {
        @if (notice(); as n) {
          <p class="notice" [class.success]="n.kind === 'success'" [class.error]="n.kind === 'error'" role="status">
            {{ n.text }}
          </p>
        }

        <section class="card stack" aria-labelledby="my-clubs-title">
          <div class="section-head">
            <h2 id="my-clubs-title">Mes clubs</h2>
            <span class="muted">{{ s.clubs.length }}</span>
          </div>
          @if (s.clubs.length > 0) {
            <ul class="rows">
              @for (m of s.clubs; track m.id) {
                <li class="row">
                  <span class="row-main">
                    <a class="agenda-title" [routerLink]="['/clubs', m.club.slug]">{{ m.club.name }}</a>
                    <small class="muted">{{ categoryLabels[m.club.category] }} · membre depuis le {{ formatDate(m.decidedAt ?? m.createdAt) }}</small>
                  </span>
                  <span class="role" [class.responsable]="m.role === 'responsable'">{{ roleLabels[m.role] }}</span>
                </li>
              }
            </ul>
          } @else {
            <p class="hint">Vous n’êtes membre d’aucun club pour le moment.</p>
            <div class="actions"><a routerLink="/clubs" class="btn primary small">Découvrir les clubs</a></div>
          }
        </section>

        <section class="card stack" aria-labelledby="my-requests-title">
          <div class="section-head">
            <h2 id="my-requests-title">Mes demandes d’adhésion</h2>
            <span class="muted">{{ s.requests.length }}</span>
          </div>
          @if (s.requests.length > 0) {
            <ul class="rows">
              @for (m of s.requests; track m.id) {
                <li class="row">
                  <span class="row-main">
                    <a class="agenda-title" [routerLink]="['/clubs', m.club.slug]">{{ m.club.name }}</a>
                    <small class="muted">Demande envoyée le {{ formatDate(m.createdAt) }}</small>
                  </span>
                  <span class="badge" [class.warn]="m.status === 'refuse'" [class.pending]="m.status === 'en_attente'">
                    {{ statusLabels[m.status] }}
                  </span>
                  @if (m.status === 'en_attente') {
                    <button type="button" class="btn ghost small" [disabled]="busyId() !== null" (click)="cancel(m)">
                      {{ busyId() === m.id ? 'Annulation…' : 'Annuler' }}
                    </button>
                  }
                </li>
              }
            </ul>
          } @else {
            <p class="hint">Aucune demande en cours.</p>
          }
        </section>

        <section class="stack" aria-labelledby="my-events-title">
          <div class="section-head">
            <h2 id="my-events-title">Mes événements à venir</h2>
            <span class="muted">{{ s.events.length }}</span>
          </div>
          @if (s.events.length > 0) {
            <app-event-list [events]="s.events" />
          } @else {
            <div class="card empty">
              <p>Vous n’êtes inscrit à aucun événement à venir.</p>
              <div class="actions"><a routerLink="/evenements" class="btn primary small">Voir l’agenda</a></div>
            </div>
          }
        </section>
      }
    </section>
  `,
})
export class MySpacePage {
  private readonly http = inject(HttpClient);
  protected readonly auth = inject(AuthService);
  protected readonly categoryLabels = CLUB_CATEGORY_LABELS;
  protected readonly roleLabels = MEMBERSHIP_ROLE_LABELS;
  protected readonly statusLabels = MEMBERSHIP_STATUS_LABELS;
  protected readonly formatDate = formatDate;

  protected readonly space = signal<MySpaceDto | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly busyId = signal<string | null>(null);
  protected readonly notice = signal<{ kind: 'success' | 'error'; text: string } | null>(null);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    if (!this.space()) this.loading.set(true);
    this.error.set(false);
    try {
      this.space.set(await firstValueFrom(this.http.get<MySpaceDto>(`${environment.apiUrl}/me/space`)));
    } catch {
      this.space.set(null);
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  /** US07 : annulation d'une demande encore en attente. */
  protected async cancel(m: MyMembershipDto): Promise<void> {
    if (this.busyId()) return;
    this.busyId.set(m.id);
    this.notice.set(null);
    try {
      await firstValueFrom(this.http.delete(`${environment.apiUrl}/clubs/${m.clubId}/membership`));
      this.notice.set({ kind: 'success', text: `Votre demande pour « ${m.club.name} » a été annulée.` });
    } catch (e) {
      this.notice.set({ kind: 'error', text: apiErrorMessage(e, 'La demande n’a pas pu être annulée.') });
    } finally {
      this.busyId.set(null);
      await this.load();
    }
  }
}