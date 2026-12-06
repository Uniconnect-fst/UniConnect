import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CLUB_CATEGORIES,
  CLUB_CATEGORY_LABELS,
  IMAGE_MAX_BYTES,
  IMAGE_TYPES,
  type ClubCategory,
  type ClubDetailDto,
  type ClubImageKind,
} from '@uniconnect/shared';
import { firstValueFrom, type Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/format';

/** US15 : profil du club (description, catégorie, logo, bannière). Réservé aux responsables. */
@Component({
  selector: 'app-club-profile',
  imports: [FormsModule],
  template: `
    <section class="card stack" aria-labelledby="profile-title">
      <div class="section-head">
        <h2 id="profile-title">Profil du club</h2>
      </div>

      @if (loading()) {
        <p class="hint">Chargement du profil…</p>
      } @else if (loadError()) {
        <p class="notice error" role="alert">Impossible de charger le profil du club.</p>
        <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
      } @else if (club(); as c) {
        @if (notice(); as n) {
          <p class="notice" [class.success]="n.kind === 'success'" [class.error]="n.kind === 'error'" role="status">{{ n.text }}</p>
        }

        <div class="field-row">
          @for (image of images(); track image.kind) {
            <div class="field">
              <label [for]="'club-' + image.kind">{{ image.label }}</label>
              @if (image.url) {
                <img class="image-preview" [class.logo]="image.kind === 'logo'" [src]="image.url" [alt]="image.label + ' du club'" />
                <div class="actions">
                  <button type="button" class="btn ghost small" [disabled]="busy()" (click)="removeImage(image.kind)">
                    {{ image.remove }}
                  </button>
                </div>
              }
              <input
                #file
                type="file"
                [id]="'club-' + image.kind"
                [accept]="accept"
                [disabled]="busy()"
                (change)="uploadImage(image.kind, file)"
              />
              <p class="hint">JPEG, PNG ou WebP, 5 Mo maximum. Enregistré dès le choix du fichier.</p>
            </div>
          }
        </div>

        <form class="form" (ngSubmit)="save()" novalidate>
          <div class="field">
            <label for="club-profile-category">Catégorie</label>
            <select id="club-profile-category" name="category" [ngModel]="category()" (ngModelChange)="category.set($event)">
              @for (value of categories; track value) {
                <option [value]="value">{{ labels[value] }}</option>
              }
            </select>
          </div>
          <div class="field">
            <label for="club-profile-description">Description</label>
            <textarea
              id="club-profile-description"
              name="description"
              rows="5"
              maxlength="2000"
              placeholder="Présentez le club en quelques phrases."
              [ngModel]="description()"
              (ngModelChange)="description.set($event)"
            ></textarea>
          </div>
          <div class="actions">
            <button type="submit" class="btn primary small" [disabled]="busy()">
              {{ busy() ? 'Enregistrement…' : 'Enregistrer le profil' }}
            </button>
          </div>
        </form>
      }
    </section>
  `,
})
export class ClubProfileComponent {
  private readonly http = inject(HttpClient);
  readonly clubId = input.required<string>();
  readonly saved = output<ClubDetailDto>();

  protected readonly categories = CLUB_CATEGORIES;
  protected readonly labels = CLUB_CATEGORY_LABELS;
  protected readonly accept = IMAGE_TYPES.join(',');

  protected readonly club = signal<ClubDetailDto | null>(null);
  protected readonly description = signal('');
  protected readonly category = signal<ClubCategory>(CLUB_CATEGORIES[0]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ kind: 'success' | 'error'; text: string } | null>(null);

  protected readonly images = computed(() => [
    { kind: 'logo' as const, label: 'Logo', remove: 'Retirer le logo', url: this.club()?.logoUrl },
    { kind: 'banner' as const, label: 'Bannière', remove: 'Retirer la bannière', url: this.club()?.bannerUrl },
  ]);

  private lastLoad = 0;

  constructor() {
    effect(() => {
      this.clubId();
      untracked(() => {
        this.notice.set(null);
        void this.load();
      });
    });
  }

  private url(path: string): string {
    return `${environment.apiUrl}/manage/clubs/${this.clubId()}/${path}`;
  }

  async load(): Promise<void> {
    const load = ++this.lastLoad;
    this.loading.set(true);
    this.loadError.set(false);
    try {
      const { club } = await firstValueFrom(this.http.get<{ club: ClubDetailDto }>(this.url('profile')));
      if (load !== this.lastLoad) return;
      this.club.set(club);
      this.description.set(club.description);
      this.category.set(club.category);
    } catch {
      if (load === this.lastLoad) this.loadError.set(true);
    } finally {
      if (load === this.lastLoad) this.loading.set(false);
    }
  }

  protected async save(): Promise<void> {
    const body = { description: this.description(), category: this.category() };
    await this.send(this.http.put<{ club: ClubDetailDto }>(this.url('profile'), body), 'Le profil du club est enregistré.');
  }

  protected async uploadImage(kind: ClubImageKind, field: HTMLInputElement): Promise<void> {
    const file = field.files?.[0];
    if (!file) return;
    field.value = '';
    if (!(IMAGE_TYPES as readonly string[]).includes(file.type) || file.size > IMAGE_MAX_BYTES) {
      this.notice.set({ kind: 'error', text: 'Choisissez une image JPEG, PNG ou WebP de 5 Mo maximum.' });
      return;
    }
    const headers = { 'Content-Type': file.type };
    await this.send(this.http.put<{ club: ClubDetailDto }>(this.url(`images/${kind}`), file, { headers }), 'L’image est enregistrée.');
  }

  protected async removeImage(kind: ClubImageKind): Promise<void> {
    await this.send(this.http.delete<{ club: ClubDetailDto }>(this.url(`images/${kind}`)), 'L’image est retirée.');
  }

  /** Les champs en cours de saisie ne sont pas touchés : envoyer une image ne perd pas la description non enregistrée. */
  private async send(request: Observable<{ club: ClubDetailDto }>, success: string): Promise<void> {
    if (this.busy()) return;
    const clubId = this.clubId();
    this.busy.set(true);
    this.notice.set(null);
    try {
      const { club } = await firstValueFrom(request);
      this.saved.emit(club);
      if (clubId !== this.clubId()) return;
      this.club.set(club);
      this.notice.set({ kind: 'success', text: success });
    } catch (e) {
      if (clubId !== this.clubId()) return;
      this.notice.set({ kind: 'error', text: apiErrorMessage(e, 'La modification n’a pas pu être enregistrée. Réessayez.') });
    } finally {
      this.busy.set(false);
    }
  }
}
