import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, type ParamMap } from '@angular/router';
import {
  CLUB_CATEGORIES,
  CLUB_CATEGORY_LABELS,
  agendaQuerySchema,
  type AgendaEventDto,
  type AgendaPageDto,
  type AgendaQuery,
  type ClubCardDto,
} from '@uniconnect/shared';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { availabilityLabel, eventDay, eventMonth, formatEventDate, registrationClosed, remainingPlaces } from './event-format';

const FILTERS = ['club', 'category', 'from', 'to'] as const;

/** Page et filtres lus dans l'URL ; une valeur invalide est ignorée sans perdre les autres. */
function readQuery(params: ParamMap): AgendaQuery {
  const raw: Record<string, string> = {};
  for (const key of ['page', ...FILTERS] as const) {
    const value = params.get(key);
    if (value && agendaQuerySchema.safeParse({ [key]: value }).success) raw[key] = value;
  }
  return agendaQuerySchema.parse(raw);
}

/** US05 : agenda des événements à venir, triés par date et paginés (`/evenements?page=2`) ; US29 : filtres. */
@Component({
  selector: 'app-agenda-page',
  imports: [RouterLink],
  template: `
    <section class="page">
      <header class="page-head">
        <p class="eyebrow">Agenda</p>
        <h1>Événements à venir</h1>
        @if (!loading() && !error()) {
          <p class="muted">{{ total() }} événement{{ total() > 1 ? 's' : '' }} à venir {{ filtered() ? 'pour ces filtres' : 'sur le campus' }}</p>
        }
      </header>

      <div class="card stack" role="search" aria-label="Filtrer l’agenda">
        <div class="field-row">
          <div class="field">
            <label for="agenda-club">Club</label>
            <select id="agenda-club" (change)="setFilter('club', $any($event.target).value)">
              <option value="" [selected]="!query().club">Tous les clubs</option>
              @for (c of clubs(); track c.slug) {
                <option [value]="c.slug" [selected]="query().club === c.slug">{{ c.name }}</option>
              }
            </select>
          </div>
          <div class="field">
            <label for="agenda-category">Catégorie</label>
            <select id="agenda-category" (change)="setFilter('category', $any($event.target).value)">
              <option value="" [selected]="!query().category">Toutes les catégories</option>
              @for (c of categories; track c) {
                <option [value]="c" [selected]="query().category === c">{{ labels[c] }}</option>
              }
            </select>
          </div>
          <div class="field">
            <label for="agenda-from">Du</label>
            <input id="agenda-from" type="date" [value]="query().from ?? ''" [max]="query().to ?? ''" (change)="setFilter('from', $any($event.target).value)" />
          </div>
          <div class="field">
            <label for="agenda-to">Au</label>
            <input id="agenda-to" type="date" [value]="query().to ?? ''" [min]="query().from ?? ''" (change)="setFilter('to', $any($event.target).value)" />
          </div>
        </div>
        @if (filtered()) {
          <div class="actions">
            <button type="button" class="btn ghost small" (click)="clearFilters()">Effacer les filtres</button>
          </div>
        }
      </div>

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
              <p>{{ filtered() ? 'Aucun événement ne correspond à ces filtres.' : 'Aucun événement à venir pour le moment.' }}</p>
            </li>
          }
        </ul>

        @if (pageCount() > 1) {
          <nav class="pager" aria-label="Pages de l’agenda">
            @if (page() > 1) {
              <a class="btn ghost small" routerLink="/evenements" [queryParams]="{ page: page() - 1 }" queryParamsHandling="merge">Précédent</a>
            }
            <span class="muted">Page {{ page() }} sur {{ pageCount() }}</span>
            @if (page() < pageCount()) {
              <a class="btn ghost small" routerLink="/evenements" [queryParams]="{ page: page() + 1 }" queryParamsHandling="merge">Suivant</a>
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
  private readonly router = inject(Router);
  protected readonly categories = CLUB_CATEGORIES;
  protected readonly labels = CLUB_CATEGORY_LABELS;

  protected readonly query = toSignal(this.route.queryParamMap.pipe(map(readQuery)), { initialValue: { page: 1 } as AgendaQuery });
  protected readonly page = computed(() => this.query().page);
  protected readonly filtered = computed(() => FILTERS.some((key) => this.query()[key]));

  /** Choix du filtre « Club » ; le club de l'URL y figure toujours, même absent de l'annuaire. */
  private readonly directory = signal<Pick<ClubCardDto, 'slug' | 'name'>[]>([]);
  protected readonly clubs = computed(() => {
    const slug = this.query().club;
    const list = this.directory();
    return !slug || list.some((c) => c.slug === slug) ? list : [...list, { slug, name: slug }];
  });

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
    void this.loadClubs();
    effect(() => {
      this.query();
      untracked(() => void this.load());
    });
  }

  /** US29 : les filtres sont gardés dans l'URL ; en changer un ramène à la première page. */
  protected setFilter(key: (typeof FILTERS)[number], value: string): void {
    void this.router.navigate(['/evenements'], {
      queryParams: { [key]: value || null, page: null },
      queryParamsHandling: 'merge',
    });
  }

  protected clearFilters(): void {
    void this.router.navigate(['/evenements']);
  }

  private async loadClubs(): Promise<void> {
    try {
      const { clubs } = await firstValueFrom(this.http.get<{ clubs: ClubCardDto[] }>(`${environment.apiUrl}/clubs`));
      this.directory.set([...clubs].sort((a, b) => a.name.localeCompare(b.name, 'fr')));
    } catch {
      /* liste des clubs indisponible : les autres filtres restent utilisables */
    }
  }

  async load(): Promise<void> {
    const load = ++this.lastLoad;
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(
        this.http.get<AgendaPageDto>(`${environment.apiUrl}/events`, { params: { ...this.query() } }),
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
