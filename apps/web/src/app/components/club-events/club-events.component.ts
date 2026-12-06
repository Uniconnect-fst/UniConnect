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
  eventInputSchema,
  VISIBILITIES,
  VISIBILITY_LABELS,
  type ApiErrorBody,
  type EventDto,
  type Visibility,
} from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CAMPUS_PLACES } from '../../pages/campus/campus-places';
import { EventRegistrationsComponent } from '../event-registrations/event-registrations.component';

const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: CAMPUS_TIMEZONE,
});

const campusParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: CAMPUS_TIMEZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** Décalage (en ms) entre l'heure du campus et UTC à l'instant donné. */
function campusOffset(utcMs: number): number {
  const p = Object.fromEntries(campusParts.formatToParts(new Date(utcMs)).map((x) => [x.type, Number(x.value)]));
  const wall = Date.UTC(p['year']!, p['month']! - 1, p['day']!, p['hour']!, p['minute']!, p['second']!);
  return wall - Math.floor(utcMs / 1000) * 1000;
}

/** Saisie « 2026-12-01T18:00 » (heure du campus) -> instant UTC ISO ; '' si la saisie est vide ou invalide. */
export function campusInputToIso(value: string): string {
  // Format strict : `Date.parse` est trop tolérant avec du texte libre.
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return '';
  const wall = Date.parse(`${value}:00Z`);
  if (Number.isNaN(wall)) return '';
  return new Date(wall - campusOffset(wall - campusOffset(wall))).toISOString();
}

/** Instant UTC ISO -> valeur d'un champ `datetime-local`, à l'heure du campus. */
export function isoToCampusInput(iso: string): string {
  const utc = Date.parse(iso);
  return new Date(utc + campusOffset(utc)).toISOString().slice(0, 16);
}

const byStart = (a: EventDto, b: EventDto) => Date.parse(a.startsAt) - Date.parse(b.startsAt);

/** US11 : événements du club (créer, modifier, annuler) dans « Gérer mon club ». */
@Component({
  selector: 'app-club-events',
  imports: [FormsModule, EventRegistrationsComponent],
  template: `
    <section class="card stack" aria-labelledby="events-title">
      <div class="section-head">
        <h2 id="events-title">Événements du club</h2>
        @if (!loading() && !loadError()) {
          <span class="badge">{{ plannedCount() }} planifié{{ plannedCount() > 1 ? 's' : '' }}</span>
        }
      </div>

      <form #eventForm class="form post-form" (ngSubmit)="submit()" novalidate>
        <h3>{{ editing() ? 'Modifier l’événement' : 'Nouvel événement' }}</h3>
        <div class="field">
          <label for="event-title">Titre</label>
          <input
            #titleInput
            id="event-title"
            name="title"
            maxlength="120"
            autocomplete="off"
            placeholder="Atelier Arduino"
            [ngModel]="title()"
            (ngModelChange)="title.set($event)"
          />
        </div>
        <div class="field">
          <label for="event-description">Description <span class="muted">(facultatif)</span></label>
          <textarea
            id="event-description"
            name="description"
            rows="3"
            maxlength="5000"
            placeholder="Programme, public visé, matériel à apporter…"
            [ngModel]="description()"
            (ngModelChange)="description.set($event)"
          ></textarea>
        </div>
        <div class="field">
          <label for="event-place">Lieu sur le campus <span class="muted">(facultatif)</span></label>
          <select id="event-place" name="place" [ngModel]="placeName()" (ngModelChange)="pickPlace($event)">
            <option value="">Choisir un lieu du plan…</option>
            @for (p of places; track p.id) {
              <option [value]="p.name">{{ p.name }}</option>
            }
          </select>
          <p class="hint">
            L’événement apparaîtra sur la
            <a href="/carte" target="_blank" rel="noopener noreferrer">carte du campus</a>. Vous pouvez aussi saisir un autre lieu ci-dessous.
          </p>
        </div>
        <div class="field">
          <label for="event-location">Lieu</label>
          <input
            id="event-location"
            name="location"
            maxlength="200"
            autocomplete="off"
            placeholder="Salle B12"
            [ngModel]="location()"
            (ngModelChange)="location.set($event)"
          />
        </div>
        <div class="field-row">
          <div class="field">
            <label for="event-start">Début</label>
            <input
              id="event-start"
              name="startsAt"
              type="datetime-local"
              [ngModel]="startsAt()"
              (ngModelChange)="startsAt.set($event)"
            />
          </div>
          <div class="field">
            <label for="event-end">Fin</label>
            <input
              id="event-end"
              name="endsAt"
              type="datetime-local"
              [ngModel]="endsAt()"
              (ngModelChange)="endsAt.set($event)"
            />
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="event-deadline">Date limite d’inscription</label>
            <input
              id="event-deadline"
              name="registrationDeadline"
              type="datetime-local"
              [ngModel]="registrationDeadline()"
              (ngModelChange)="registrationDeadline.set($event)"
            />
          </div>
          <div class="field">
            <label for="event-capacity">Capacité <span class="muted">(nombre de places)</span></label>
            <input
              id="event-capacity"
              name="capacity"
              type="number"
              min="1"
              step="1"
              placeholder="30"
              [ngModel]="capacity()"
              (ngModelChange)="capacity.set($event)"
            />
          </div>
        </div>
        <p class="hint">Dates et heures à l’heure du campus (Tunis).</p>
        <fieldset class="field">
          <legend>Visibilité</legend>
          <div class="choices">
            @for (v of visibilities; track v) {
              <label class="choice">
                <input
                  type="radio"
                  name="event-visibility"
                  [value]="v"
                  [checked]="visibility() === v"
                  (change)="visibility.set(v)"
                />
                {{ visibilityLabels[v] }}
              </label>
            }
          </div>
        </fieldset>

        @if (formError()) {
          <p class="notice error" role="alert">{{ formError() }}</p>
        }

        <div class="actions">
          <button type="submit" class="btn primary" [disabled]="busy()">
            {{ busy() ? 'Enregistrement…' : editing() ? 'Enregistrer' : 'Créer l’événement' }}
          </button>
          @if (editing()) {
            <button type="button" class="btn ghost" [disabled]="busy()" (click)="cancelEdit()">
              Abandonner la modification
            </button>
          }
        </div>
      </form>

      @if (notice(); as n) {
        <p class="notice" [class.success]="n.kind === 'success'" [class.error]="n.kind === 'error'" role="status">
          {{ n.text }}
        </p>
      }

      @if (loading()) {
        <p class="hint">Chargement des événements…</p>
      } @else if (loadError()) {
        <p class="notice error" role="alert">{{ loadError() }}</p>
        <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
      } @else {
        <ul class="posts">
          @for (e of events(); track e.id) {
            <li class="post" [class.editing]="e.id === editingId()">
              <div class="post-head">
                <strong>
                  {{ e.title }}
                  @if (e.status === 'annule') {
                    <span class="badge warn">Annulé</span>
                  }
                  @if (e.visibility === 'membres') {
                    <span class="badge">Membres uniquement</span>
                  }
                  @if (e.isHidden) {
                    <span class="badge warn">Masqué par l’administration</span>
                  }
                </strong>
                <small class="muted">Du {{ formatDate(e.startsAt) }} au {{ formatDate(e.endsAt) }} · {{ e.location }}</small>
                <small class="muted">
                  {{ e.registeredCount }} / {{ e.capacity }} inscrit{{ e.registeredCount > 1 ? 's' : '' }} · inscriptions
                  jusqu’au {{ formatDate(e.registrationDeadline) }}
                </small>
              </div>
              @if (e.description) {
                <p class="post-content">{{ e.description }}</p>
              }
              <div class="actions">
                <button
                  type="button"
                  class="btn ghost small"
                  [attr.aria-expanded]="registrationsOf() === e.id"
                  (click)="toggleRegistrations(e.id)"
                >
                  {{ registrationsOf() === e.id ? 'Masquer les inscrits' : 'Voir les inscrits' }}
                </button>
                @if (e.status !== 'annule') {
                  <button type="button" class="btn ghost small" [disabled]="busy()" (click)="startEdit(e)">Modifier</button>
                  <button type="button" class="btn ghost small danger" [disabled]="busy()" (click)="cancelEvent(e)">
                    Annuler l’événement
                  </button>
                }
              </div>
              @if (registrationsOf() === e.id) {
                <app-event-registrations [clubId]="clubId()" [eventId]="e.id" />
              }
            </li>
          } @empty {
            <li class="none">Aucun événement pour le moment.</li>
          }
        </ul>
      }
    </section>
  `,
})
export class ClubEventsComponent {
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);
  private readonly eventForm = viewChild<ElementRef<HTMLFormElement>>('eventForm');
  private readonly titleInput = viewChild<ElementRef<HTMLInputElement>>('titleInput');
  readonly clubId = input.required<string>();

  protected readonly events = signal<EventDto[]>([]);
  protected readonly plannedCount = computed(() => this.events().filter((e) => e.status === 'planifie').length);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);

  protected readonly title = signal('');
  protected readonly description = signal('');
  protected readonly location = signal('');
  protected readonly places = CAMPUS_PLACES;
  /** Lieu du plan correspondant au champ « Lieu » (vide si la saisie est libre). */
  protected readonly placeName = computed(() => (this.places.some((p) => p.name === this.location()) ? this.location() : ''));

  /** Choisir un lieu du plan remplit le champ « Lieu » ; revenir à « Choisir… » efface seulement un lieu du plan. */
  protected pickPlace(name: string): void {
    if (name) this.location.set(name);
    else if (this.placeName()) this.location.set('');
  }
  /** Valeurs des champs `datetime-local`, à l'heure du campus. */
  protected readonly startsAt = signal('');
  protected readonly endsAt = signal('');
  protected readonly registrationDeadline = signal('');
  protected readonly capacity = signal<number | null>(null);
  protected readonly visibility = signal<Visibility>('public');
  protected readonly visibilities = VISIBILITIES;
  protected readonly visibilityLabels = VISIBILITY_LABELS;
  protected readonly editingId = signal<string | null>(null);
  protected readonly editing = computed(() => this.editingId() !== null);
  /** US14 : événement dont la liste des inscrits est dépliée. */
  protected readonly registrationsOf = signal<string | null>(null);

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
        this.registrationsOf.set(null);
        void this.load();
      });
    });
  }

  private get baseUrl(): string {
    return `${environment.apiUrl}/manage/clubs/${this.clubId()}/events`;
  }

  protected formatDate(iso: string): string {
    return dateFormat.format(new Date(iso));
  }

  async load(): Promise<void> {
    const load = ++this.lastLoad;
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const res = await firstValueFrom(this.http.get<{ events: EventDto[] }>(this.baseUrl));
      if (load === this.lastLoad) this.events.set(res.events);
    } catch {
      if (load === this.lastLoad) this.loadError.set('Impossible de charger les événements.');
    } finally {
      if (load === this.lastLoad) this.loading.set(false);
    }
  }

  protected startEdit(e: EventDto): void {
    this.editingId.set(e.id);
    this.title.set(e.title);
    this.description.set(e.description);
    this.location.set(e.location);
    this.startsAt.set(isoToCampusInput(e.startsAt));
    this.endsAt.set(isoToCampusInput(e.endsAt));
    this.registrationDeadline.set(isoToCampusInput(e.registrationDeadline));
    this.capacity.set(e.capacity);
    this.visibility.set(e.visibility);
    this.formError.set(null);
    this.notice.set(null);
    // Le formulaire est en haut de la section : on l'amène à l'écran, sinon « Modifier » semble sans effet.
    afterNextRender(
      () => {
        this.eventForm()?.nativeElement.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
        this.titleInput()?.nativeElement.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  protected toggleRegistrations(eventId: string): void {
    this.registrationsOf.update((open) => (open === eventId ? null : eventId));
  }

  protected cancelEdit(): void {
    this.resetForm();
  }

  private resetForm(): void {
    this.editingId.set(null);
    this.title.set('');
    this.description.set('');
    this.location.set('');
    this.startsAt.set('');
    this.endsAt.set('');
    this.registrationDeadline.set('');
    this.capacity.set(null);
    this.visibility.set('public');
    this.formError.set(null);
  }

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    const parsed = eventInputSchema.safeParse({
      title: this.title(),
      description: this.description(),
      location: this.location(),
      startsAt: campusInputToIso(this.startsAt()),
      endsAt: campusInputToIso(this.endsAt()),
      registrationDeadline: campusInputToIso(this.registrationDeadline()),
      capacity: this.capacity(),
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
        const res = await firstValueFrom(
          this.http.put<{ event: EventDto }>(`${this.baseUrl}/${editingId}`, parsed.data),
        );
        this.events.update((list) => list.map((e) => (e.id === editingId ? res.event : e)).sort(byStart));
        this.notice.set({ kind: 'success', text: 'Événement modifié.' });
      } else {
        const res = await firstValueFrom(this.http.post<{ event: EventDto }>(this.baseUrl, parsed.data));
        this.events.update((list) => [...list, res.event].sort(byStart));
        this.notice.set({ kind: 'success', text: 'Événement créé.' });
      }
      this.resetForm();
    } catch (e) {
      const err = e as HttpErrorResponse;
      const body = err.error as ApiErrorBody | undefined;
      this.formError.set(body?.error?.message ?? 'L’événement n’a pas pu être enregistré.');
      if (err.status === 404) {
        this.resetForm();
        void this.load();
      }
    } finally {
      this.busy.set(false);
    }
  }

  /** L'événement annulé reste dans la liste avec le statut « Annulé ». */
  protected async cancelEvent(e: EventDto): Promise<void> {
    const message = `Annuler l’événement « ${e.title} » ? Il restera visible avec le statut « annulé ».`;
    if (this.busy() || !window.confirm(message)) return;
    this.busy.set(true);
    this.notice.set(null);
    try {
      const res = await firstValueFrom(this.http.post<{ event: EventDto }>(`${this.baseUrl}/${e.id}/cancel`, {}));
      this.events.update((list) => list.map((x) => (x.id === e.id ? res.event : x)));
      if (this.editingId() === e.id) this.resetForm();
      this.notice.set({ kind: 'success', text: 'Événement annulé.' });
    } catch (err) {
      const body = (err as HttpErrorResponse).error as ApiErrorBody | undefined;
      this.notice.set({ kind: 'error', text: body?.error?.message ?? 'L’événement n’a pas pu être annulé.' });
      if ((err as HttpErrorResponse).status === 404) void this.load();
    } finally {
      this.busy.set(false);
    }
  }
}
