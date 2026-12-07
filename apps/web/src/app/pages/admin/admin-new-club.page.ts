import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CLUB_CATEGORIES,
  CLUB_CATEGORY_LABELS,
  can,
  slugify,
  type ClubCategory,
  type ClubDto,
  type StudentSummary,
} from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/format';
import { AuthService } from '../../core/services/auth.service';
import { AdminNavComponent } from './admin-nav.component';

/** US17 : création d'un club et désignation de son responsable parmi les étudiants. */
@Component({
  selector: 'app-admin-new-club-page',
  imports: [FormsModule, AdminNavComponent],
  template: `
    <section class="page">
      <header class="page-head">
        <p class="eyebrow">{{ teacher() ? 'Espace enseignant' : 'Administration' }}</p>
        <h1>{{ teacher() ? 'Créer un club officiel' : 'Créer un club' }}</h1>
        <p class="muted">Renseignez le club, puis désignez son responsable parmi les étudiants.</p>
        <app-admin-nav />
      </header>

      @if (created(); as done) {
        <div class="notice success" role="status">
          <strong>Le club « {{ done.club.name }} » a été créé.</strong>
          <span>Adresse de sa page : <code>/clubs/{{ done.club.slug }}</code></span>
          <span>{{ done.responsable.firstName }} {{ done.responsable.lastName }} peut maintenant gérer ce club.</span>
        </div>
      }

      <form class="card form" (ngSubmit)="submit()" novalidate>
        <div class="field">
          <label for="club-name">Nom du club</label>
          <input
            id="club-name"
            name="name"
            autocomplete="off"
            maxlength="80"
            placeholder="Club Robotique"
            [ngModel]="name()"
            (ngModelChange)="name.set($event)"
          />
          @if (slug()) {
            <p class="hint">Adresse générée automatiquement : <code>/clubs/{{ slug() }}</code></p>
          } @else {
            <p class="hint">L'adresse de la page du club est générée à partir du nom.</p>
          }
        </div>

        <div class="field">
          <label for="club-category">Catégorie</label>
          <select id="club-category" name="category" [ngModel]="category()" (ngModelChange)="category.set($event)">
            @for (c of categories; track c) {
              <option [value]="c">{{ labels[c] }}</option>
            }
          </select>
        </div>

        <div class="field">
          <label for="club-description">Description <span class="muted">(facultatif)</span></label>
          <textarea
            id="club-description"
            name="description"
            rows="4"
            maxlength="2000"
            placeholder="Présentez le club en quelques phrases."
            [ngModel]="description()"
            (ngModelChange)="description.set($event)"
          ></textarea>
        </div>

        <fieldset class="field">
          <legend>Responsable du club</legend>
          @if (selected(); as s) {
            <div class="chosen">
              <span>
                <strong>{{ s.firstName }} {{ s.lastName }}</strong>
                <small>{{ s.email }}</small>
              </span>
              <button type="button" class="btn ghost small" (click)="selected.set(null)">Changer</button>
            </div>
          } @else {
            <input
              name="search"
              type="search"
              aria-label="Rechercher un étudiant"
              placeholder="Rechercher un étudiant par nom ou e-mail"
              [ngModel]="query()"
              (ngModelChange)="search($event)"
            />
            @if (searchError()) {
              <p class="hint error-text" role="alert">{{ searchError() }}</p>
            } @else if (loading()) {
              <p class="hint">Recherche…</p>
            } @else {
              <ul class="results">
                @for (s of results(); track s.id) {
                  <li>
                    <button type="button" (click)="selected.set(s)">
                      <strong>{{ s.firstName }} {{ s.lastName }}</strong>
                      <small>{{ s.email }}</small>
                    </button>
                  </li>
                } @empty {
                  <li class="none">Aucun étudiant ne correspond à cette recherche.</li>
                }
              </ul>
            }
          }
        </fieldset>

        @if (error()) {
          <p class="notice error" role="alert">{{ error() }}</p>
        }

        <div class="actions">
          <button type="submit" class="btn primary" [disabled]="!canSubmit()">
            {{ busy() ? 'Création…' : 'Créer le club' }}
          </button>
          @if (!canSubmit() && !busy()) {
            <span class="hint">{{ missing() }}</span>
          }
        </div>
      </form>
    </section>
  `,
})
export class AdminNewClubPage {
  private readonly http = inject(HttpClient);
  protected readonly categories = CLUB_CATEGORIES;
  protected readonly labels = CLUB_CATEGORY_LABELS;

  /** US20 : un enseignant ne voit et ne crée que des clubs officiels. */
  private readonly auth = inject(AuthService);
  protected readonly teacher = computed(() => can(this.auth.user(), 'nav:clubs-officiels'));

  protected readonly name = signal('');
  protected readonly description = signal('');
  protected readonly category = signal<ClubCategory>(CLUB_CATEGORIES[0]);
  protected readonly slug = computed(() => slugify(this.name()));

  protected readonly query = signal('');
  protected readonly results = signal<StudentSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly searchError = signal<string | null>(null);
  protected readonly selected = signal<StudentSummary | null>(null);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly created = signal<{ club: ClubDto; responsable: StudentSummary } | null>(null);

  protected readonly missing = computed(() => {
    if (this.name().trim().length < 2 || !this.slug()) return 'Saisissez le nom du club.';
    if (!this.selected()) return 'Désignez un responsable.';
    return '';
  });
  protected readonly canSubmit = computed(() => !this.busy() && this.missing() === '');

  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastRequest = 0;

  constructor() {
    void this.loadStudents('');
  }

  protected search(q: string): void {
    this.query.set(q);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.loadStudents(q), 250);
  }

  private async loadStudents(q: string): Promise<void> {
    const request = ++this.lastRequest;
    this.loading.set(true);
    this.searchError.set(null);
    try {
      const res = await firstValueFrom(
        this.http.get<{ students: StudentSummary[] }>(`${environment.apiUrl}/admin/students`, { params: { q } }),
      );
      if (request === this.lastRequest) this.results.set(res.students);
    } catch {
      if (request === this.lastRequest) this.searchError.set('La recherche a échoué. Réessayez.');
    } finally {
      if (request === this.lastRequest) this.loading.set(false);
    }
  }

  protected async submit(): Promise<void> {
    const responsable = this.selected();
    if (!responsable || !this.canSubmit()) return;
    this.busy.set(true);
    this.error.set(null);
    this.created.set(null);
    try {
      const res = await firstValueFrom(
        this.http.post<{ club: ClubDto }>(`${environment.apiUrl}/admin/clubs`, {
          name: this.name(),
          description: this.description(),
          category: this.category(),
          responsableId: responsable.id,
        }),
      );
      this.created.set({ club: res.club, responsable });
      this.name.set('');
      this.description.set('');
      this.selected.set(null);
      this.query.set('');
      void this.loadStudents('');
    } catch (e) {
      this.error.set(apiErrorMessage(e, 'Le club n’a pas pu être créé. Réessayez.'));
    } finally {
      this.busy.set(false);
    }
  }
}