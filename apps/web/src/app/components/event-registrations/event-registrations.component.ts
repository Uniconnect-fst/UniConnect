import { HttpClient } from '@angular/common/http';
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import type { EventRegistrationsDto } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage, formatDateTime } from '../../core/format';

/** US14 : inscrits d'un événement (nom, e-mail), nombre total / capacité. Réservé aux responsables du club. */
@Component({
  selector: 'app-event-registrations',
  template: `
    <div class="stack registrations" [attr.aria-label]="'Inscrits à ' + (data()?.event?.title ?? 'l’événement')">
      @if (loading()) {
        <p class="hint">Chargement des inscrits…</p>
      } @else if (loadError()) {
        <p class="notice error" role="alert">{{ loadError() }}</p>
        <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
      } @else if (data(); as d) {
        <p>
          <strong>{{ d.event.registeredCount }} / {{ d.event.capacity }}</strong>
          inscrit{{ d.event.registeredCount > 1 ? 's' : '' }}
          @if (d.event.registeredCount >= d.event.capacity) {
            <span class="badge warn">Complet</span>
          }
        </p>
        <ul class="members">
          @for (r of d.registrations; track r.id) {
            <li class="member">
              <div class="member-who">
                <strong>{{ r.student.firstName }} {{ r.student.lastName }}</strong>
                <small><a [href]="'mailto:' + r.student.email">{{ r.student.email }}</a></small>
                <small class="muted">Inscrit le {{ formatDate(r.registeredAt) }}</small>
              </div>
            </li>
          } @empty {
            <li class="none">Aucun inscrit pour le moment.</li>
          }
        </ul>
      }
    </div>
  `,
})
export class EventRegistrationsComponent {
  private readonly http = inject(HttpClient);
  readonly clubId = input.required<string>();
  readonly eventId = input.required<string>();

  protected readonly data = signal<EventRegistrationsDto | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly formatDate = formatDateTime;

  private lastLoad = 0;

  constructor() {
    effect(() => {
      this.clubId();
      this.eventId();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const load = ++this.lastLoad;
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const url = `${environment.apiUrl}/manage/clubs/${this.clubId()}/events/${this.eventId()}/registrations`;
      const res = await firstValueFrom(this.http.get<EventRegistrationsDto>(url));
      if (load === this.lastLoad) this.data.set(res);
    } catch (e) {
      if (load === this.lastLoad) this.loadError.set(apiErrorMessage(e, 'Impossible de charger les inscrits.'));
    } finally {
      if (load === this.lastLoad) this.loading.set(false);
    }
  }
}
