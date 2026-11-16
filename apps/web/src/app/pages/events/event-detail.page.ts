import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { AgendaEventDto } from '@uniconnect/shared';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { formatEventDate, placesLabel, remainingPlaces } from './event-format';

/** US05 : détail d'un événement (date, lieu, club organisateur, places restantes, date limite d'inscription). */
@Component({
  selector: 'app-event-detail-page',
  imports: [RouterLink],
  template: `
    <section class="page">
      <a routerLink="/evenements" class="back">← Retour à l’agenda</a>

      @if (loading()) {
        <p class="hint">Chargement de l’événement…</p>
      } @else if (notFound()) {
        <div class="card empty">
          <p><strong>Événement introuvable</strong></p>
          <p class="muted">Il n’existe pas, ou il est réservé aux membres du club.</p>
        </div>
      } @else if (error()) {
        <p class="notice error" role="alert">{{ error() }}</p>
        <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
      } @else if (event(); as e) {
        <header class="page-head">
          <p class="eyebrow">Événement · {{ e.club.name }}</p>
          <h1>{{ e.title }}</h1>
          <div class="agenda-tags">
            @if (e.status === 'annule') {
              <span class="badge warn">Annulé</span>
            }
            @if (e.visibility === 'membres') {
              <span class="badge">Membres uniquement</span>
            }
            @if (e.isHidden) {
              <span class="badge warn">Masqué par l’administration</span>
            }
          </div>
        </header>

        @if (e.status === 'annule') {
          <p class="notice error" role="status">Cet événement a été annulé par ses organisateurs.</p>
        }

        <div class="card stack">
          <dl class="report-details">
            <dt>Début</dt>
            <dd>{{ formatDate(e.startsAt) }}</dd>
            <dt>Fin</dt>
            <dd>{{ formatDate(e.endsAt) }}</dd>
            <dt>Lieu</dt>
            <dd>{{ e.location }}</dd>
            <dt>Club organisateur</dt>
            <dd>{{ e.club.name }}</dd>
            <dt>Places</dt>
            <dd>
              <span class="badge" [class.warn]="remaining(e) === 0">{{ places(e) }}</span>
              <span class="muted"> sur {{ e.capacity }}</span>
            </dd>
            <dt>Inscription jusqu’au</dt>
            <dd>{{ formatDate(e.registrationDeadline) }}</dd>
          </dl>
        </div>

        @if (e.description) {
          <div class="card stack">
            <h2>À propos</h2>
            <p class="post-content">{{ e.description }}</p>
          </div>
        }
      }
    </section>
  `,
})
export class EventDetailPage {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly eventId = toSignal(this.route.paramMap.pipe(map((params) => params.get('eventId') ?? '')), {
    initialValue: '',
  });

  protected readonly event = signal<AgendaEventDto | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly formatDate = formatEventDate;
  protected readonly remaining = remainingPlaces;
  protected readonly places = placesLabel;

  private lastLoad = 0;

  constructor() {
    effect(() => {
      this.eventId();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const id = this.eventId();
    if (!id) return;
    const load = ++this.lastLoad;
    this.loading.set(true);
    this.notFound.set(false);
    this.error.set(null);
    try {
      const res = await firstValueFrom(
        this.http.get<{ event: AgendaEventDto }>(`${environment.apiUrl}/events/${encodeURIComponent(id)}`),
      );
      if (load === this.lastLoad) this.event.set(res.event);
    } catch (e) {
      if (load !== this.lastLoad) return;
      const status = (e as HttpErrorResponse).status;
      // 400 : identifiant mal formé dans l'adresse ; 404 : inconnu ou non visible.
      if (status === 404 || status === 400) this.notFound.set(true);
      else this.error.set('Impossible de charger l’événement. Réessayez dans un instant.');
    } finally {
      if (load === this.lastLoad) this.loading.set(false);
    }
  }
}
