import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CAMPUS_TIMEZONE,
  postInputSchema,
  VISIBILITIES,
  VISIBILITY_LABELS,
  type ApiErrorBody,
  type PostDto,
  type Visibility,
} from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: CAMPUS_TIMEZONE,
});

/** US10 : annonces du club (publier, modifier, supprimer) dans « Gérer mon club ». */
@Component({
  selector: 'app-club-posts',
  imports: [FormsModule],
  template: `
    <section class="card stack" aria-labelledby="posts-title">
      <div class="section-head">
        <h2 id="posts-title">Annonces du club</h2>
        @if (!loading() && !loadError()) {
          <span class="badge">{{ posts().length }} publiée{{ posts().length > 1 ? 's' : '' }}</span>
        }
      </div>

      <form #postForm class="form post-form" (ngSubmit)="submit()" novalidate>
        <h3>{{ editing() ? 'Modifier l’annonce' : 'Nouvelle annonce' }}</h3>
        <div class="field">
          <label for="post-title">Titre</label>
          <input
            #titleInput
            id="post-title"
            name="title"
            maxlength="120"
            autocomplete="off"
            placeholder="Réunion de rentrée"
            [ngModel]="title()"
            (ngModelChange)="title.set($event)"
          />
        </div>
        <div class="field">
          <label for="post-content">Contenu</label>
          <textarea
            id="post-content"
            name="content"
            rows="4"
            maxlength="5000"
            placeholder="Informations à partager avec les membres et les visiteurs du club."
            [ngModel]="content()"
            (ngModelChange)="content.set($event)"
          ></textarea>
        </div>
        <div class="field">
          <label for="post-image">Image <span class="muted">(facultatif, adresse https://…)</span></label>
          <input
            id="post-image"
            name="imageUrl"
            type="url"
            maxlength="500"
            autocomplete="off"
            placeholder="https://…/affiche.png"
            [ngModel]="imageUrl()"
            (ngModelChange)="imageUrl.set($event)"
          />
        </div>
        <fieldset class="field">
          <legend>Visibilité</legend>
          <div class="choices">
            @for (v of visibilities; track v) {
              <label class="choice">
                <input
                  type="radio"
                  name="visibility"
                  [value]="v"
                  [checked]="visibility() === v"
                  (change)="visibility.set(v)"
                />
                {{ visibilityLabels[v] }}
              </label>
            }
          </div>
          <p class="hint">« Membres uniquement » : invisible des visiteurs et des étudiants non membres du club.</p>
        </fieldset>

        @if (formError()) {
          <p class="notice error" role="alert">{{ formError() }}</p>
        }

        <div class="actions">
          <button type="submit" class="btn primary" [disabled]="busy()">
            {{ busy() ? 'Enregistrement…' : editing() ? 'Enregistrer' : 'Publier' }}
          </button>
          @if (editing()) {
            <button type="button" class="btn ghost" [disabled]="busy()" (click)="cancelEdit()">Annuler</button>
          }
        </div>
      </form>

      @if (notice(); as n) {
        <p class="notice" [class.success]="n.kind === 'success'" [class.error]="n.kind === 'error'" role="status">
          {{ n.text }}
        </p>
      }

      @if (loading()) {
        <p class="hint">Chargement des annonces…</p>
      } @else if (loadError()) {
        <p class="notice error" role="alert">{{ loadError() }}</p>
        <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
      } @else {
        <ul class="posts">
          @for (p of posts(); track p.id) {
            <li class="post" [class.editing]="p.id === editingId()">
              <div class="post-head">
                <strong>
                  {{ p.title }}
                  @if (p.visibility === 'membres') {
                    <span class="badge">Membres uniquement</span>
                  }
                  @if (p.isHidden) {
                    <span class="badge warn">Masquée par l’administration</span>
                  }
                </strong>
                <small class="muted">
                  {{ formatDate(p.createdAt) }}
                  @if (p.author) {
                    · {{ p.author.firstName }} {{ p.author.lastName }}
                  }
                  @if (p.updatedAt !== p.createdAt) {
                    · modifiée
                  }
                </small>
              </div>
              @if (p.imageUrl) {
                <img class="post-image" [src]="p.imageUrl" [alt]="'Image de l’annonce ' + p.title" loading="lazy" />
              }
              <p class="post-content">{{ p.content }}</p>
              <div class="actions">
                <button type="button" class="btn ghost small" [disabled]="busy()" (click)="startEdit(p)">Modifier</button>
                <button type="button" class="btn ghost small danger" [disabled]="busy()" (click)="remove(p)">
                  Supprimer
                </button>
              </div>
            </li>
          } @empty {
            <li class="none">Aucune annonce publiée pour le moment.</li>
          }
        </ul>
      }
    </section>
  `,
})
export class ClubPostsComponent {
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);
  private readonly postForm = viewChild<ElementRef<HTMLFormElement>>('postForm');
  private readonly titleInput = viewChild<ElementRef<HTMLInputElement>>('titleInput');
  readonly clubId = input.required<string>();

  protected readonly posts = signal<PostDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);

  protected readonly title = signal('');
  protected readonly content = signal('');
  protected readonly imageUrl = signal('');
  /** US16 : « public » ou « membres ». */
  protected readonly visibility = signal<Visibility>('public');
  protected readonly visibilities = VISIBILITIES;
  protected readonly visibilityLabels = VISIBILITY_LABELS;
  protected readonly editingId = signal<string | null>(null);
  protected readonly editing = computed(() => this.editingId() !== null);

  protected readonly busy = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly notice = signal<{ kind: 'success' | 'error'; text: string } | null>(null);

  private lastLoad = 0;

  constructor() {
    // Changement de club dans le sélecteur : on repart d'un formulaire vide et on recharge.
    effect(() => {
      this.clubId();
      untracked(() => {
        this.resetForm();
        this.notice.set(null);
        void this.load();
      });
    });
  }

  private get baseUrl(): string {
    return `${environment.apiUrl}/manage/clubs/${this.clubId()}/posts`;
  }

  protected formatDate(iso: string): string {
    return dateFormat.format(new Date(iso));
  }

  async load(): Promise<void> {
    const load = ++this.lastLoad;
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const res = await firstValueFrom(this.http.get<{ posts: PostDto[] }>(this.baseUrl));
      if (load === this.lastLoad) this.posts.set(res.posts);
    } catch {
      if (load === this.lastLoad) this.loadError.set('Impossible de charger les annonces.');
    } finally {
      if (load === this.lastLoad) this.loading.set(false);
    }
  }

  protected startEdit(p: PostDto): void {
    this.editingId.set(p.id);
    this.title.set(p.title);
    this.content.set(p.content);
    this.imageUrl.set(p.imageUrl ?? '');
    this.visibility.set(p.visibility);
    this.formError.set(null);
    this.notice.set(null);
    // Le formulaire est en haut de la section : on l'amène à l'écran, sinon « Modifier » semble sans effet.
    afterNextRender(
      () => {
        this.postForm()?.nativeElement.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
        this.titleInput()?.nativeElement.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  protected cancelEdit(): void {
    this.resetForm();
  }

  private resetForm(): void {
    this.editingId.set(null);
    this.title.set('');
    this.content.set('');
    this.imageUrl.set('');
    this.visibility.set('public');
    this.formError.set(null);
  }

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    const parsed = postInputSchema.safeParse({
      title: this.title(),
      content: this.content(),
      imageUrl: this.imageUrl(),
      visibility: this.visibility(),
    });
    if (!parsed.success) {
      this.formError.set(parsed.error.issues[0]?.message ?? 'Saisie invalide.');
      return;
    }
    const editingId = this.editingId();
    this.busy.set(true);
    this.formError.set(null);
    this.notice.set(null);
    try {
      if (editingId) {
        const res = await firstValueFrom(this.http.put<{ post: PostDto }>(`${this.baseUrl}/${editingId}`, parsed.data));
        this.posts.update((list) => list.map((p) => (p.id === editingId ? res.post : p)));
        this.notice.set({ kind: 'success', text: 'Annonce modifiée.' });
      } else {
        const res = await firstValueFrom(this.http.post<{ post: PostDto }>(this.baseUrl, parsed.data));
        this.posts.update((list) => [res.post, ...list]);
        this.notice.set({ kind: 'success', text: 'Annonce publiée.' });
      }
      this.resetForm();
    } catch (e) {
      const err = e as HttpErrorResponse;
      const body = err.error as ApiErrorBody | undefined;
      this.formError.set(body?.error?.message ?? 'L’annonce n’a pas pu être enregistrée.');
      if (err.status === 404) {
        this.resetForm();
        void this.load();
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(p: PostDto): Promise<void> {
    if (this.busy() || !window.confirm(`Supprimer l’annonce « ${p.title} » ? Cette action est définitive.`)) return;
    this.busy.set(true);
    this.notice.set(null);
    try {
      await firstValueFrom(this.http.delete(`${this.baseUrl}/${p.id}`));
      this.posts.update((list) => list.filter((x) => x.id !== p.id));
      if (this.editingId() === p.id) this.resetForm();
      this.notice.set({ kind: 'success', text: 'Annonce supprimée.' });
    } catch (e) {
      const err = e as HttpErrorResponse;
      if (err.status === 404) {
        // Déjà supprimée ailleurs : le résultat voulu est atteint.
        this.posts.update((list) => list.filter((x) => x.id !== p.id));
        this.notice.set({ kind: 'success', text: 'Annonce supprimée.' });
      } else {
        this.notice.set({ kind: 'error', text: 'L’annonce n’a pas pu être supprimée.' });
      }
    } finally {
      this.busy.set(false);
    }
  }
}
