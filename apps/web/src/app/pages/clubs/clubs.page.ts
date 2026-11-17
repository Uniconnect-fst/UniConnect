import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  CLUB_CATEGORIES,
  CLUB_CATEGORY_LABELS,
  clubDirectoryQuerySchema,
  type ClubCardDto,
  type ClubCategory,
} from '@uniconnect/shared';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ClubCardComponent } from '../../components/club-card/club-card.component';
import { apiErrorMessage } from '../../core/format';

/** US03 : annuaire des clubs — recherche par nom et filtre par catégorie, conservés dans l'URL. */
@Component({
  selector: 'app-clubs-page',
  imports: [ClubCardComponent],
  template: `
    <section class="page wide">
      <header class="dir-head">
        <div class="page-head">
          <h1>Découvrez les clubs de votre campus</h1>
          <p class="muted">Trouvez un club, envoyez votre demande d’adhésion et suivez ses événements au même endroit.</p>
        </div>
        <div class="search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input
            type="search"
            aria-label="Rechercher un club par son nom"
            placeholder="Rechercher un club"
            [value]="draft()"
            (input)="onSearch($any($event.target).value)"
          />
        </div>
      </header>

      <div class="toolbar">
        <div class="chips" role="group" aria-label="Filtrer par catégorie">
          <button type="button" class="chip-btn" [class.active]="!category()" [attr.aria-pressed]="!category()" (click)="setCategory(null)">
            Toutes
          </button>
          @for (c of categories; track c) {
            <button
              type="button"
              class="chip-btn"
              [class.active]="category() === c"
              [attr.aria-pressed]="category() === c"
              (click)="setCategory(c)"
            >
              {{ labels[c] }}
            </button>
          }
        </div>
      </div>

      @if (loading()) {
        <div class="club-grid" aria-hidden="true">
          @for (i of [1, 2, 3, 4, 5, 6]; track i) {
            <div class="skeleton card-skeleton"></div>
          }
        </div>
      } @else if (error()) {
        <p class="notice error" role="alert">Impossible de charger l’annuaire. Réessayez dans un instant.</p>
        <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
      } @else {
        <p class="muted result-count" role="status">{{ countLabel() }}</p>
        @if (notice(); as n) {
          <p class="notice" [class.success]="n.kind === 'success'" [class.error]="n.kind === 'error'" role="status">
            {{ n.text }}
          </p>
        }
        @if (clubs().length > 0) {
          <div class="club-grid">
            @for (club of clubs(); track club.id) {
              <app-club-card [club]="club" [busy]="joiningId() === club.id" (join)="join($event)" />
            }
          </div>
        } @else {
          <div class="card empty">
            <p><strong>Aucun club ne correspond</strong></p>
            @if (filtered()) {
              <p class="muted">Essayez un autre nom ou une autre catégorie.</p>
              <div class="actions">
                <button type="button" class="btn ghost small" (click)="reset()">Effacer les filtres</button>
              </div>
            } @else {
              <p class="muted">Les clubs apparaîtront ici dès leur création.</p>
            }
          </div>
        }
      }
    </section>
  `,
})
export class ClubsPage {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly categories = CLUB_CATEGORIES;
  protected readonly labels = CLUB_CATEGORY_LABELS;

  /** Filtres lus dans l'URL (`/clubs?q=robot&categorie=tech`). */
  private readonly query = toSignal(
    this.route.queryParamMap.pipe(
      map((params) => {
        const parsed = clubDirectoryQuerySchema.safeParse({
          q: params.get('q') ?? undefined,
          category: params.get('categorie') ?? undefined,
        });
        return parsed.success ? parsed.data : { q: '', category: undefined };
      }),
    ),
    { initialValue: { q: '', category: undefined } },
  );
  protected readonly category = computed(() => this.query().category ?? null);
  protected readonly filtered = computed(() => !!this.query().q || !!this.query().category);

  /** Texte en cours de saisie (l'URL est mise à jour après une courte pause). */
  protected readonly draft = signal('');
  protected readonly clubs = signal<ClubCardDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly joiningId = signal<string | null>(null);
  protected readonly notice = signal<{ kind: 'success' | 'error'; text: string } | null>(null);
  protected readonly countLabel = computed(() => {
    const n = this.clubs().length;
    return n === 0 ? 'Aucun club' : n === 1 ? '1 club' : `${n} clubs`;
  });

  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastLoad = 0;

  constructor() {
    effect(() => {
      const { q } = this.query();
      untracked(() => {
        this.draft.set(q);
        void this.load();
      });
    });
  }

  protected onSearch(value: string): void {
    this.draft.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.navigate({ q: value.trim() || null }), 250);
  }

  protected setCategory(category: ClubCategory | null): void {
    this.navigate({ categorie: category });
  }

  protected reset(): void {
    clearTimeout(this.timer);
    this.navigate({ q: null, categorie: null });
  }

  private navigate(queryParams: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** US07 : demande d'adhésion envoyée depuis la carte (sans message) ; la carte affiche « Envoyée ». */
  protected async join(club: ClubCardDto): Promise<void> {
    if (this.joiningId()) return;
    this.joiningId.set(club.id);
    this.notice.set(null);
    try {
      await firstValueFrom(this.http.post(`${environment.apiUrl}/clubs/${club.id}/membership`, {}));
      this.clubs.update((list) => list.map((c) => (c.id === club.id ? { ...c, membershipStatus: 'en_attente' as const } : c)));
      this.notice.set({ kind: 'success', text: `Demande envoyée à « ${club.name} ». Retrouvez-la dans Mon espace.` });
    } catch (e) {
      this.notice.set({ kind: 'error', text: apiErrorMessage(e, 'La demande n’a pas pu être envoyée.') });
    } finally {
      this.joiningId.set(null);
    }
  }

  async load(): Promise<void> {
    const load = ++this.lastLoad;
    const { q, category } = this.query();
    this.loading.set(true);
    this.error.set(false);
    try {
      const params: Record<string, string> = {};
      if (q) params['q'] = q;
      if (category) params['category'] = category;
      const res = await firstValueFrom(this.http.get<{ clubs: ClubCardDto[] }>(`${environment.apiUrl}/clubs`, { params }));
      if (load === this.lastLoad) this.clubs.set(res.clubs);
    } catch {
      if (load === this.lastLoad) this.error.set(true);
    } finally {
      if (load === this.lastLoad) this.loading.set(false);
    }
  }
}