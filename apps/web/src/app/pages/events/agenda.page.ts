import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { agendaQuerySchema, type AgendaEventDto, type AgendaPageDto } from '@uniconnect/shared';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { availabilityLabel, eventDay, eventMonth, formatEventDate, registrationClosed, remainingPlaces } from './event-format';

/** US05 : agenda des événements à venir, triés par date et paginés (`/evenements?page=2`). */
@Component({
  selector: 'app-agenda-page',
  imports: [RouterLink],
  template: `
    <section class="page">
      <header class="page-head">
        <p class="eyebrow">Agenda</p>
        <h1>Événements à venir</h1>
        @if (!loading() && !error()) {
          <p class="muted">{{ total() }} événement{{ total() > 1 ? 's' : '' }} à venir sur le campus</p>
        }
      </header>

      @if (loading()) {
        <p class="hint">Chargement de l’agenda…</p>
      } @else if (error()) {
        <p class="notice error" role="alert">{{ error() }}</p>
        <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
      } @else {
        <ul class="agenda">
          @for (e of events(); track e.id) {
            <li class="card agenda-item event-row" [class.cancelled]="e.status === 'annule'">
              <div class="date-block" aria-hidden="true">
                <span>{{ day(e.startsAt) }}</span>
                <small>{{ month(e.startsAt) }}</small>
              </div>
              <div class="post-head">
                <a class="agenda-title" [routerLink]="['/evenements', e.id]">{{ e.title }}</a>
                <small class="muted">{{ formatDate(e.startsAt) }} · {{ e.location }}</small>
                <small class="muted">Organisé par <a class="quiet-link" [routerLink]="['/clubs', e.club.slug]">{{ e.club.name }}</a></small>
              </div>
              <div class="agenda-tags">
                @if (e.status === 'annule') {
                  <span class="badge warn">Annulé</span>
                } @else {
                  <span class="badge" [class.warn]="remaining(e) === 0" [class.pending]="closed(e) && remaining(e) > 0">{{ places(e) }}</span>
                }
                @if (e.visibility === 'membres') {
                  <span class="badge">Membres uniquement</span>
                }
                @if (e.isHidden) {
                  <span class="badge warn">Masqué par l’administration</span>
                }
              </div>
            </li>
          } @empty {
            <li class="card empty">
              <p>Aucun événement à venir pour le moment.</p>
            </li>
          }
        </ul>

        @if (pageCount() > 1) {
          <nav class="pager" aria-label="Pages de l’agenda">
            @if (page() > 1) {
              <a class="btn ghost small" routerLink="/evenements" [queryParams]="{ page: page() - 1 }">Précédent</a>
            }
            <span class="muted">Page {{ page() }} sur {{ pageCount() }}</span>
            @if (page() < pageCount()) {
              <a class="btn ghost small" routerLink="/evenements" [queryParams]="{ page: page() + 1 }">Suivant</a>
            }
          </nav>
        }
      }
    </section>
  `,
})
export class AgendaPage {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  /** Numéro de page lu dans l'URL ; 1 si absent ou invalide. */
  protected readonly page = toSignal(
    this.route.queryParamMap.pipe(
      map((params) => {
        const parsed = agendaQuerySchema.safeParse({ page: params.get('page') ?? undefined });
        return parsed.success ? parsed.data.page : 1;
      }),
    ),
    { initialValue: 1 },
  );

  protected readonly events = signal<AgendaEventDto[]>([]);
  protected readonly total = signal(0);
  private readonly pageSize = signal(10);
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly formatDate = formatEventDate;
  protected readonly day = eventDay;
  protected readonly month = eventMonth;
  protected readonly remaining = remainingPlaces;
  protected readonly places = availabilityLabel;
  protected readonly closed = registrationClosed;

  private lastLoad = 0;

  constructor() {
    effect(() => {
      this.page();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const load = ++this.lastLoad;
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(
        this.http.get<AgendaPageDto>(`${environment.apiUrl}/events`, { params: { page: this.page() } }),
      );
      if (load !== this.lastLoad) return;
      this.events.set(res.events);
      this.total.set(res.total);
      this.pageSize.set(res.pageSize);
    } catch {
      if (load === this.lastLoad) this.error.set('Impossible de charger l’agenda. Réessayez dans un instant.');
    } finally {
      if (load === this.lastLoad) this.loading.set(false);
    }
  }
}
