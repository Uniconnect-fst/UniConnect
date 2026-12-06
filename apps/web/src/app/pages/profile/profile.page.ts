import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { STUDY_LEVELS, profileInputSchema, type ProfileDto } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/format';
import { AuthService } from '../../core/services/auth.service';

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

/** US24 : l'étudiant complète son profil (photo, filière, niveau, bio). */
@Component({
  selector: 'app-profile-page',
  imports: [FormsModule],
  template: `
    <section class="page">
      <header class="page-head">
        <p class="eyebrow">Mon espace</p>
        <h1>Mon profil</h1>
        <p class="muted">Les responsables voient ces informations quand vous demandez à rejoindre leur club.</p>
      </header>

      @if (loading()) {
        <p class="hint">Chargement du profil…</p>
      } @else if (loadError()) {
        <p class="notice error" role="alert">Impossible de charger votre profil. Réessayez dans un instant.</p>
        <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
      } @else {
        <form class="card form" (ngSubmit)="save()" novalidate>
          <div class="field">
            <label for="profile-photo">Photo <span class="muted">(facultatif)</span></label>
            <div class="actions">
              <span class="avatar large" aria-hidden="true">
                @if (photoUrl(); as url) {
                  <img [src]="url" alt="" />
                } @else {
                  {{ initials() }}
                }
              </span>
              @if (photoUrl()) {
                <button type="button" class="btn ghost small" [disabled]="busy()" (click)="removePhoto(input)">Retirer la photo</button>
              }
            </div>
            <input
              #input
              id="profile-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-describedby="photo-help"
              [disabled]="busy()"
              (change)="choosePhoto(input)"
            />
            <p id="photo-help" class="hint">JPEG, PNG ou WebP, 5 Mo maximum.</p>
            @if (photoError()) {
              <p class="hint error-text" role="alert">{{ photoError() }}</p>
            }
          </div>

          <div class="field-row">
            <div class="field">
              <label for="profile-filiere">Filière</label>
              <input
                id="profile-filiere"
                name="filiere"
                maxlength="80"
                placeholder="Informatique"
                [ngModel]="filiere()"
                (ngModelChange)="filiere.set($event)"
              />
              @if (errors()['filiere']; as message) {
                <p class="hint error-text" role="alert">{{ message }}</p>
              }
            </div>
            <div class="field">
              <label for="profile-niveau">Niveau</label>
              <select id="profile-niveau" name="niveau" [ngModel]="niveau()" (ngModelChange)="niveau.set($event)">
                <option value="">Non renseigné</option>
                @for (level of levels; track level) {
                  <option [value]="level">{{ level }}</option>
                }
              </select>
              @if (errors()['niveau']; as message) {
                <p class="hint error-text" role="alert">{{ message }}</p>
              }
            </div>
          </div>

          <div class="field">
            <label for="profile-bio">Bio <span class="muted">(facultatif)</span></label>
            <textarea
              id="profile-bio"
              name="bio"
              rows="4"
              maxlength="500"
              placeholder="Présentez-vous en quelques phrases."
              [ngModel]="bio()"
              (ngModelChange)="bio.set($event)"
            ></textarea>
            <p class="hint">{{ bio().length }} / 500 caractères</p>
            @if (errors()['bio']; as message) {
              <p class="hint error-text" role="alert">{{ message }}</p>
            }
          </div>

          @if (notice(); as n) {
            <p class="notice" [class.success]="n.kind === 'success'" [class.error]="n.kind === 'error'" role="status">{{ n.text }}</p>
          }

          <div class="actions">
            <button type="submit" class="btn primary" [disabled]="busy() || hasErrors()">
              {{ busy() ? 'Enregistrement…' : 'Enregistrer' }}
            </button>
          </div>
        </form>
      }
    </section>
  `,
})
export class ProfilePage {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly url = `${environment.apiUrl}/me/profile`;
  protected readonly levels = STUDY_LEVELS;

  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ kind: 'success' | 'error'; text: string } | null>(null);

  protected readonly filiere = signal('');
  protected readonly niveau = signal('');
  protected readonly bio = signal('');

  /** Photo enregistrée, puis modification en attente : un fichier, null (à retirer) ou undefined (inchangée). */
  private readonly savedPhoto = signal<string | null>(null);
  private readonly pendingPhoto = signal<File | null | undefined>(undefined);
  private readonly preview = signal<string | null>(null);
  protected readonly photoError = signal<string | null>(null);
  protected readonly photoUrl = computed(() => (this.pendingPhoto() === undefined ? this.savedPhoto() : this.preview()));

  protected readonly initials = computed(() => {
    const u = this.auth.user();
    return u ? (`${u.firstName[0] ?? ''}${u.lastName[0] ?? ''}` || (u.email[0] ?? '')).toUpperCase() : '';
  });

  /** Mêmes règles que l'API : premier message d'erreur par champ. */
  protected readonly errors = computed<Record<string, string>>(() => {
    const parsed = profileInputSchema.safeParse({ ...this.fields(), avatarUrl: null });
    if (parsed.success) return {};
    const messages: Record<string, string> = {};
    for (const issue of parsed.error.issues) messages[String(issue.path[0])] ??= issue.message;
    return messages;
  });
  protected readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clearPreview());
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      const { profile } = await firstValueFrom(this.http.get<{ profile: ProfileDto }>(this.url));
      this.show(profile);
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  protected choosePhoto(input: HTMLInputElement): void {
    const file = input.files?.[0];
    if (!file) return;
    // Le fichier est gardé ici : vider le champ permet de rechoisir le même après l'avoir retiré.
    input.value = '';
    this.photoError.set(null);
    if (!PHOTO_TYPES.includes(file.type) || file.size > PHOTO_MAX_BYTES) {
      this.photoError.set('Choisissez une image JPEG, PNG ou WebP de 5 Mo maximum.');
      return;
    }
    this.clearPreview();
    this.preview.set(URL.createObjectURL(file));
    this.pendingPhoto.set(file);
  }

  protected removePhoto(input: HTMLInputElement): void {
    input.value = '';
    this.photoError.set(null);
    this.clearPreview();
    this.pendingPhoto.set(this.savedPhoto() ? null : undefined);
  }

  protected async save(): Promise<void> {
    if (this.busy() || this.hasErrors()) return;
    this.busy.set(true);
    this.notice.set(null);
    try {
      const photo = this.pendingPhoto();
      if (photo !== undefined) {
        this.savedPhoto.set(await this.auth.setPhoto(photo));
        this.pendingPhoto.set(undefined);
        this.clearPreview();
      }
      const { profile } = await firstValueFrom(
        this.http.put<{ profile: ProfileDto }>(this.url, { ...this.fields(), avatarUrl: this.savedPhoto() }),
      );
      this.show(profile);
      this.auth.user.update((u) => u && { ...u, avatarUrl: profile.avatarUrl });
      this.notice.set({ kind: 'success', text: 'Votre profil est enregistré.' });
    } catch (e) {
      this.notice.set({ kind: 'error', text: apiErrorMessage(e, 'Le profil n’a pas pu être enregistré. Réessayez.') });
    } finally {
      this.busy.set(false);
    }
  }

  private fields() {
    return { filiere: this.filiere(), niveau: this.niveau(), bio: this.bio() };
  }

  private show(profile: ProfileDto): void {
    this.filiere.set(profile.filiere ?? '');
    this.niveau.set(profile.niveau ?? '');
    this.bio.set(profile.bio ?? '');
    this.savedPhoto.set(profile.avatarUrl);
  }

  private clearPreview(): void {
    const url = this.preview();
    if (url) URL.revokeObjectURL(url);
    this.preview.set(null);
  }
}
