import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { can, type AgendaEventDto, type ApiErrorBody, type EventDetailDto } from '@uniconnect/shared';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ReportButtonComponent } from '../../components/report-button/report-button.component';
import { AuthService } from '../../core/services/auth.service';
import { downloadEventIcs } from './calendar-download';
import { formatEventDate, placesLabel, remainingPlaces } from './event-format';

/**
 * US05 : détail d'un événement (date, lieu, club organisateur, places restantes, date limite d'inscription).
 * US12 : inscription et désinscription de l'étudiant connecté.
 * US21 : signalement de l'événement.
 * US26 : ajout à l'agenda personnel (.ics). US27 : liste d'attente quand l'événement est complet.
 */
@Component({
  selector: 'app-event-detail-page',
  imports: [RouterLink, ReportButtonComponent],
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
            <dd><a [routerLink]="['/clubs', e.club.slug]">{{ e.club.name }}</a></dd>
            <dt>Places</dt>
            <dd>
              <span class="badge" [class.warn]="remaining(e) === 0">{{ places(e) }}</span>
              <span class="muted"> sur {{ e.capacity }}</span>
            </dd>
            <dt>Inscription jusqu’au</dt>
            <dd>{{ formatDate(e.registrationDeadline) }}</dd>
          </dl>
          @if (e.status !== 'annule') {
            <div class="actions">
              <button type="button" class="btn ghost small" (click)="addToCalendar()">Ajouter à l’agenda</button>
            </div>
          }
        </div>

        <section class="card stack" aria-labelledby="registration-title">
          <h2 id="registration-title">Inscription</h2>

          @if (notice(); as n) {
            <p class="notice" [class.success]="n.kind === 'success'" [class.error]="n.kind === 'error'" role="status">
              {{ n.text }}
            </p>
          }

          @if (isRegistered()) {
            <p><strong>Vous êtes inscrit à cet événement.</strong></p>
            @if (started()) {
              <p class="hint">L’événement a commencé : la désinscription n’est plus possible.</p>
            } @else {
              <div class="actions">
                <button type="button" class="btn ghost" [disabled]="busy()" (click)="unregister()">
                  {{ busy() ? 'Enregistrement…' : 'Se désinscrire' }}
                </button>
              </div>
            }
          } @else if (waitlistPosition(); as position) {
            <p><strong>Vous êtes dans la liste d’attente (position {{ position }}).</strong></p>
            <p class="hint">Si une place se libère, vous serez inscrit automatiquement, dans l’ordre d’arrivée.</p>
            @if (!started()) {
              <div class="actions">
                <button type="button" class="btn ghost" [disabled]="busy()" (click)="leaveWaitlist()">
                  {{ busy() ? 'Enregistrement…' : 'Quitter la liste d’attente' }}
                </button>
              </div>
            }
          } @else if (closedReason(); as reason) {
            <p class="hint">{{ reason }}</p>
          } @else if (!auth.isAuthenticated()) {
            <p class="hint">Connectez-vous avec un compte étudiant pour réserver votre place.</p>
            <div class="actions">
              <a routerLink="/connexion" class="btn primary">Se connecter</a>
              <a routerLink="/inscription" class="btn ghost">Créer un compte</a>
            </div>
          } @else if (!canRegister()) {
            <p class="hint">L’inscription aux événements est réservée aux étudiants.</p>
          } @else if (isFull()) {
            <p><strong>Cet événement est complet.</strong></p>
            <p class="hint">
              Rejoignez la liste d’attente : si quelqu’un se désiste, la première personne en attente est inscrite
              automatiquement.
            </p>
            <div class="actions">
              <button type="button" class="btn primary" [disabled]="busy()" (click)="joinWaitlist()">
                {{ busy() ? 'Enregistrement…' : 'Rejoindre la liste d’attente' }}
              </button>
            </div>
          } @else {
            <div class="actions">
              <button type="button" class="btn primary" [disabled]="busy()" (click)="register()">
                {{ busy() ? 'Enregistrement…' : 'S’inscrire' }}
              </button>
            </div>
          }
        </section>

        @if (e.description) {
          <div class="card stack">
            <h2>À propos</h2>
            <p class="post-content">{{ e.description }}</p>
          </div>
        }

        @if (auth.isAuthenticated()) {
          <app-report-button targetType="event" [targetId]="e.id" />
        }
      }
    </section>
  `,
})
export class EventDetailPage {
  private readonly http = inject(HttpClient);
  private readonly doc = inject(DOCUMENT);
  private readonly route = inject(ActivatedRoute);
  private readonly eventId = toSignal(this.route.paramMap.pipe(map((params) => params.get('eventId') ?? '')), {
    initialValue: '',
  });

  protected readonly auth = inject(AuthService);

  protected readonly event = signal<AgendaEventDto | null>(null);
  /** US12 : l'utilisateur connecté est-il inscrit ? */
  protected readonly isRegistered = signal(false);
  /** US27 : rang dans la liste d'attente (1 = prochain promu), null si l'utilisateur n'y est pas. */
  protected readonly waitlistPosition = signal<number | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ kind: 'success' | 'error'; text: string } | null>(null);
  protected readonly canRegister = computed(() => can(this.auth.user(), 'event:register'));
  protected readonly started = computed(() => {
    const e = this.event();
    return !!e && Date.parse(e.startsAt) <= Date.now();
  });
  /** US12 : raison pour laquelle on ne peut plus s'inscrire, ou null si les inscriptions sont ouvertes. */
  protected readonly closedReason = computed(() => {
    const e = this.event();
    if (!e) return null;
    if (e.status === 'annule') return 'Les inscriptions sont fermées : l’événement est annulé.';
    if (Date.now() > Date.parse(e.registrationDeadline)) return 'La date limite d’inscription est passée.';
    return null;
  });
  /** US27 : événement complet (les étudiants peuvent alors rejoindre la liste d'attente). */
  protected readonly isFull = computed(() => {
    const e = this.event();
    return !!e && remainingPlaces(e) === 0;
  });
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly formatDate = formatEventDate;
  protected readonly remaining = remainingPlaces;
  protected readonly places = placesLabel;

  private lastLoad = 0;

  constructor() {
    // Rechargé quand l'adresse change, et quand l'utilisateur se connecte ou se déconnecte (inscription à jour).
    effect(() => {
      this.eventId();
      this.auth.user()?.id;
      untracked(() => {
        this.notice.set(null);
        void this.load();
      });
    });
  }

  private eventUrl(id: string): string {
    return `${environment.apiUrl}/events/${encodeURIComponent(id)}`;
  }

  private apply(detail: EventDetailDto): void {
    this.event.set(detail.event);
    this.isRegistered.set(detail.isRegistered);
    this.waitlistPosition.set(detail.waitlistPosition ?? null);
  }

  /** US26 : télécharge l'événement en fichier .ics pour l'agenda personnel. */
  protected addToCalendar(): void {
    const e = this.event();
    if (e) downloadEventIcs(e, this.doc);
  }

  /** US12 : s'inscrire. */
  protected register(): Promise<void> {
    return this.changeRegistration('POST', 'registration', 'Inscription enregistrée : votre place est réservée.');
  }

  /** US12 : se désinscrire. */
  protected unregister(): Promise<void> {
    return this.changeRegistration('DELETE', 'registration', 'Vous êtes désinscrit de cet événement.');
  }

  /** US27 : rejoindre la liste d'attente d'un événement complet. */
  protected joinWaitlist(): Promise<void> {
    return this.changeRegistration(
      'POST',
      'waitlist',
      'Vous êtes dans la liste d’attente : une place vous sera attribuée si quelqu’un se désiste.',
    );
  }

  /** US27 : quitter la liste d'attente. */
  protected leaveWaitlist(): Promise<void> {
    return this.changeRegistration('DELETE', 'waitlist', 'Vous avez quitté la liste d’attente.');
  }

  private async changeRegistration(
    method: 'POST' | 'DELETE',
    resource: 'registration' | 'waitlist',
    success: string,
  ): Promise<void> {
    const id = this.eventId();
    if (this.busy() || !id) return;
    this.busy.set(true);
    this.notice.set(null);
    try {
      const res = await firstValueFrom(
        this.http.request<EventDetailDto>(method, `${this.eventUrl(id)}/${resource}`),
      );
      this.apply(res);
      this.notice.set({ kind: 'success', text: success });
    } catch (e) {
      const err = e as HttpErrorResponse;
      const body = err.error as ApiErrorBody | undefined;
      this.notice.set({ kind: 'error', text: body?.error?.message ?? 'L’opération n’a pas pu être enregistrée.' });
      // Refus (complet, annulé, date limite…) : l'état affiché n'était plus à jour, on le recharge.
      if (err.status === 409 || err.status === 404) await this.load();
    } finally {
      this.busy.set(false);
    }
  }

  async load(): Promise<void> {
    const id = this.eventId();
    if (!id) return;
    const load = ++this.lastLoad;
    this.loading.set(true);
    this.notFound.set(false);
    this.error.set(null);
    try {
      const res = await firstValueFrom(this.http.get<EventDetailDto>(this.eventUrl(id)));
      if (load === this.lastLoad) this.apply(res);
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
