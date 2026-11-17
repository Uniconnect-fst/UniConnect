import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CLUB_CATEGORY_LABELS, can, type ClubPageDto, type MyMembershipDto } from '@uniconnect/shared';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { clubInitials } from '../../components/club-card/club-card.component';
import { EventListComponent } from '../../components/event-list/event-list.component';
import { ReportButtonComponent } from '../../components/report-button/report-button.component';
import { apiErrorMessage, formatDate, formatDateTime, httpStatus } from '../../core/format';
import { AuthService } from '../../core/services/auth.service';
import { formatEventDate, remainingPlaces } from '../events/event-format';

type Notice = { kind: 'success' | 'error'; text: string };

/**
 * US04 : page d'un club (`/clubs/nom-du-club`) — description, bannière, responsables, annonces, événements.
 * US07 : demander à rejoindre le club (message facultatif), annuler sa demande, quitter le club.
 */
@Component({
  selector: 'app-club-page',
  imports: [RouterLink, FormsModule, EventListComponent, ReportButtonComponent],
  template: `
    <section class="page wide">
      <a routerLink="/clubs" class="back">← Tous les clubs</a>

      @if (loading()) {
        <div class="skeleton banner-skeleton" aria-hidden="true"></div>
        <p class="hint">Chargement du club…</p>
      } @else if (notFound()) {
        <div class="card empty">
          <p><strong>Club introuvable</strong></p>
          <p class="muted">Ce club n’existe pas ou n’est plus actif.</p>
          <div class="actions"><a routerLink="/clubs" class="btn primary small">Voir l’annuaire</a></div>
        </div>
      } @else if (error()) {
        <p class="notice error" role="alert">Impossible de charger ce club. Réessayez dans un instant.</p>
        <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
      } @else if (page(); as p) {
        <header class="club-header" [attr.data-category]="p.club.category">
          @if (p.club.bannerUrl; as banner) {
            <div class="club-banner" [style.background-image]="'url(' + banner + ')'"></div>
          }
          <div class="club-identity">
            <span class="club-avatar large" aria-hidden="true">
              @if (p.club.logoUrl; as logo) {
                <img [src]="logo" alt="" />
              } @else {
                {{ initials() }}
              }
            </span>
            <div class="club-title">
              <h1>{{ p.club.name }}</h1>
              <p class="club-sub">
                @if (p.club.isOfficial) {
                  <span>✓ Club officiel</span> ·
                }
                {{ categoryLabels[p.club.category] }}
                @if (!p.club.isActive) {
                  · <span class="badge warn">Désactivé, visible des administrateurs</span>
                }
              </p>
            </div>
            <div class="club-cta">
              @switch (headerState()) {
                @case ('visitor') {
                  <a routerLink="/connexion" class="btn primary">Rejoindre le club</a>
                }
                @case ('can') {
                  <button type="button" class="btn primary" (click)="startJoin()">Rejoindre le club</button>
                }
                @case ('pending') {
                  <span class="btn sent">✓ Demande envoyée</span>
                }
                @case ('member') {
                  <span class="btn sent">✓ Membre du club</span>
                }
                @case ('manager') {
                  <a routerLink="/gerer-mon-club" class="btn primary">Gérer le club</a>
                }
              }
            </div>
          </div>
        </header>

        <dl class="stats" aria-label="Le club en chiffres">
          <div class="stat">
            <dt>Membres</dt>
            <dd>{{ p.club.memberCount }}</dd>
          </div>
          <div class="stat">
            <dt>Événements à venir</dt>
            <dd>{{ p.events.length }}</dd>
          </div>
          <div class="stat">
            <dt>Annonces</dt>
            <dd>{{ p.posts.length }}</dd>
          </div>
        </dl>

        <div class="pill-tabs" role="tablist" aria-label="Sections du club">
          @for (t of tabs; track t.id) {
            <button
              type="button"
              role="tab"
              class="pill-tab"
              [class.active]="tab() === t.id"
              [attr.aria-selected]="tab() === t.id"
              (click)="tab.set(t.id)"
            >
              {{ t.label }}
            </button>
          }
        </div>

        <div class="club-layout">
          <div class="stack">
            @if (tab() === 'about') {
              <section class="side-card stack" aria-labelledby="about-title">
                <h2 id="about-title">À propos du club</h2>
                @if (p.club.description) {
                  <p class="post-content">{{ p.club.description }}</p>
                } @else {
                  <p class="hint">Ce club n’a pas encore rédigé sa présentation.</p>
                }
              </section>
            }

            @if (tab() !== 'events') {
              <section class="stack" aria-labelledby="posts-title">
                <h2 id="posts-title">{{ tab() === 'about' ? 'Annonces récentes' : 'Annonces' }}</h2>
                @if (shownPosts().length > 0) {
                  <ul class="posts">
                    @for (post of shownPosts(); track post.id) {
                      <li class="post">
                        <div class="post-head">
                          <strong>
                            {{ post.title }}
                            @if (post.visibility === 'membres') {
                              <span class="badge">Membres uniquement</span>
                            }
                            @if (post.isHidden) {
                              <span class="badge warn">Masquée par l’administration</span>
                            }
                          </strong>
                          <small class="muted">
                            {{ formatDate(post.createdAt) }}
                            @if (post.author; as a) {
                              · {{ a.firstName }} {{ a.lastName }}
                            }
                          </small>
                        </div>
                        <p class="post-content">{{ post.content }}</p>
                        @if (post.imageUrl; as image) {
                          <img class="post-image" [src]="image" alt="" loading="lazy" />
                        }
                        @if (auth.isAuthenticated()) {
                          <app-report-button targetType="post" [targetId]="post.id" />
                        }
                      </li>
                    }
                  </ul>
                } @else {
                  <p class="hint">Les responsables n’ont encore rien publié.</p>
                }
              </section>
            } @else {
              <section class="stack" aria-labelledby="club-events-title">
                <h2 id="club-events-title">Événements à venir</h2>
                @if (p.events.length > 0) {
                  <app-event-list [events]="p.events" />
                } @else {
                  <p class="hint">Aucun événement à venir. <a routerLink="/evenements">Voir tous les événements du campus</a></p>
                }
              </section>
            }
          </div>

          <aside class="stack">
            <section class="side-card" aria-labelledby="team-title">
              <h2 id="team-title" class="side-title">
                {{ p.responsables.length > 1 ? 'Responsables du club' : 'Responsable du club' }}
              </h2>
              @for (r of p.responsables; track r.id) {
                <p class="person">
                  <span class="person-avatar" aria-hidden="true">{{ (r.firstName[0] || '') + (r.lastName[0] || '') }}</span>
                  <span>{{ r.firstName }} {{ r.lastName }}</span>
                </p>
              } @empty {
                <p class="hint">Aucun responsable pour le moment.</p>
              }
            </section>

            @if (nextEvent(); as next) {
              <section class="side-card" aria-labelledby="next-title">
                <p id="next-title" class="side-eyebrow">Prochain événement</p>
                <a class="side-event" [routerLink]="['/evenements', next.id]">{{ next.title }}</a>
                <small class="muted">{{ formatEventDate(next.startsAt) }} · {{ next.location }}</small>
                <a class="btn tint small" [routerLink]="['/evenements', next.id]">
                  {{ nextEventOpen() ? 'S’inscrire' : 'Voir l’événement' }}
                </a>
              </section>
            }

            @if (showJoinPanel()) {
            <section class="panel" aria-labelledby="join-title">
              <h2 id="join-title">Adhésion</h2>

              @if (notice(); as n) {
                <p class="notice" [class.success]="n.kind === 'success'" [class.error]="n.kind === 'error'" role="status">
                  {{ n.text }}
                </p>
              }

              @if (!canJoin()) {
                <p class="hint">L’adhésion aux clubs est réservée aux étudiants.</p>
              } @else if (membership()?.status === 'accepte') {
                <p>
                  <strong>
                    {{ membership()!.role === 'responsable' ? 'Vous êtes responsable de ce club.' : 'Vous êtes membre de ce club.' }}
                  </strong>
                </p>
                @if (membership()!.role === 'responsable') {
                  <a routerLink="/gerer-mon-club" class="btn primary">Gérer le club</a>
                }
                @if (confirmLeave()) {
                  <p class="hint">Quitter le club ? Vous perdrez l’accès aux contenus réservés aux membres.</p>
                  <div class="actions">
                    <button type="button" class="btn danger-solid small" [disabled]="busy()" (click)="withdraw()">
                      {{ busy() ? 'Enregistrement…' : 'Oui, quitter' }}
                    </button>
                    <button type="button" class="btn ghost small" [disabled]="busy()" (click)="confirmLeave.set(false)">
                      Annuler
                    </button>
                  </div>
                } @else {
                  <button type="button" class="btn ghost small" (click)="confirmLeave.set(true)">Quitter le club</button>
                }
              } @else if (membership()?.status === 'en_attente') {
                <p><strong>Votre demande est en attente.</strong></p>
                <p class="hint">Envoyée le {{ formatDateTime(membership()!.createdAt) }}. Un responsable du club va l’examiner.</p>
                <button type="button" class="btn ghost small" [disabled]="busy()" (click)="withdraw()">
                  {{ busy() ? 'Enregistrement…' : 'Annuler ma demande' }}
                </button>
              } @else {
                @if (membership()?.status === 'refuse') {
                  <p class="hint">Votre précédente demande a été refusée. Vous pouvez en envoyer une nouvelle.</p>
                }
                @if (composing()) {
                  <div class="field">
                    <label for="join-message">Message <span class="muted">(facultatif)</span></label>
                    <textarea
                      id="join-message"
                      rows="4"
                      maxlength="500"
                      placeholder="Présentez-vous en quelques mots aux responsables du club."
                      [ngModel]="message()"
                      (ngModelChange)="message.set($event)"
                    ></textarea>
                    <p class="hint">{{ message().length }} / 500</p>
                  </div>
                  <div class="actions">
                    <button type="button" class="btn primary" [disabled]="busy()" (click)="request()">
                      {{ busy() ? 'Envoi…' : 'Envoyer la demande' }}
                    </button>
                    <button type="button" class="btn ghost" [disabled]="busy()" (click)="composing.set(false)">Annuler</button>
                  </div>
                } @else {
                  <p class="hint">Envoyez une demande : un responsable du club l’acceptera ou la refusera.</p>
                  <button type="button" class="btn primary" (click)="composing.set(true)">Rejoindre le club</button>
                }
              }
            </section>
            }

            @if (auth.isAuthenticated()) {
              <app-report-button targetType="club" [targetId]="p.club.id" />
            }
          </aside>
        </div>
      }
    </section>
  `,
})
export class ClubPage {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  protected readonly auth = inject(AuthService);
  protected readonly categoryLabels = CLUB_CATEGORY_LABELS;
  protected readonly formatDate = formatDate;
  protected readonly formatDateTime = formatDateTime;

  private readonly slug = toSignal(this.route.paramMap.pipe(map((params) => params.get('slug') ?? '')), {
    initialValue: '',
  });

  protected readonly page = signal<ClubPageDto | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal(false);

  protected readonly membership = computed<MyMembershipDto | null>(() => this.page()?.membership ?? null);
  protected readonly canJoin = computed(() => can(this.auth.user(), 'membership:request'));
  protected readonly initials = computed(() => clubInitials(this.page()?.club.name ?? ''));
  protected readonly membersLabel = computed(() => {
    const n = this.page()?.club.memberCount ?? 0;
    return n > 1 ? `${n} membres` : `${n} membre`;
  });

  protected readonly tabs = [
    { id: 'about', label: 'À propos' },
    { id: 'posts', label: 'Annonces' },
    { id: 'events', label: 'Événements' },
  ] as const;
  protected readonly tab = signal<'about' | 'posts' | 'events'>('about');
  protected readonly formatEventDate = formatEventDate;

  /** Annonces affichées : les trois plus récentes dans « À propos », toutes dans « Annonces ». */
  protected readonly shownPosts = computed(() => {
    const posts = this.page()?.posts ?? [];
    return this.tab() === 'about' ? posts.slice(0, 3) : posts;
  });
  protected readonly nextEvent = computed(() => this.page()?.events.find((e) => e.status === 'planifie') ?? null);
  protected readonly nextEventOpen = computed(() => {
    const e = this.nextEvent();
    return !!e && remainingPlaces(e) > 0 && Date.now() <= Date.parse(e.registrationDeadline);
  });

  /** Bouton principal de l'en-tête : dépend du lecteur et de son adhésion. */
  protected readonly headerState = computed<'visitor' | 'can' | 'pending' | 'member' | 'manager' | 'none'>(() => {
    const user = this.auth.user();
    const club = this.page()?.club;
    if (!user) return 'visitor';
    if (club && can(user, 'club:manage', { clubId: club.id })) return 'manager';
    if (!this.canJoin()) return 'none';
    const status = this.membership()?.status;
    if (status === 'accepte') return 'member';
    if (status === 'en_attente') return 'pending';
    return 'can';
  });

  /** Le panneau d'adhésion n'apparaît que quand il y a quelque chose à dire ou à faire. */
  protected readonly showJoinPanel = computed(
    () => this.auth.isAuthenticated() && (!this.canJoin() || !!this.membership() || this.composing() || !!this.notice()),
  );

  protected readonly composing = signal(false);
  protected readonly message = signal('');
  protected readonly confirmLeave = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<Notice | null>(null);

  private lastLoad = 0;

  constructor() {
    effect(() => {
      this.slug();
      // Recharge aussi quand l'utilisateur se connecte ou se déconnecte (contenus « membres », adhésion).
      this.auth.user()?.id;
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const slug = this.slug();
    if (!slug) return;
    const load = ++this.lastLoad;
    if (!this.page()) this.loading.set(true);
    this.notFound.set(false);
    this.error.set(false);
    try {
      const res = await firstValueFrom(
        this.http.get<ClubPageDto>(`${environment.apiUrl}/clubs/by-slug/${encodeURIComponent(slug)}`),
      );
      if (load === this.lastLoad) this.page.set(res);
    } catch (e) {
      if (load !== this.lastLoad) return;
      this.page.set(null);
      if (httpStatus(e) === 404) this.notFound.set(true);
      else this.error.set(true);
    } finally {
      if (load === this.lastLoad) this.loading.set(false);
    }
  }

  protected startJoin(): void {
    this.composing.set(true);
    setTimeout(() => document.getElementById('join-message')?.focus());
  }

  protected async request(): Promise<void> {
    const club = this.page()?.club;
    if (!club || this.busy()) return;
    this.busy.set(true);
    this.notice.set(null);
    try {
      await firstValueFrom(
        this.http.post(`${environment.apiUrl}/clubs/${club.id}/membership`, { message: this.message().trim() }),
      );
      this.composing.set(false);
      this.message.set('');
      this.notice.set({ kind: 'success', text: 'Demande envoyée. Vous la retrouverez dans Mon espace.' });
    } catch (e) {
      this.notice.set({ kind: 'error', text: apiErrorMessage(e, 'La demande n’a pas pu être envoyée.') });
    } finally {
      this.busy.set(false);
      await this.load();
    }
  }

  protected async withdraw(): Promise<void> {
    const club = this.page()?.club;
    if (!club || this.busy()) return;
    const wasMember = this.membership()?.status === 'accepte';
    this.busy.set(true);
    this.notice.set(null);
    try {
      await firstValueFrom(this.http.delete(`${environment.apiUrl}/clubs/${club.id}/membership`));
      this.notice.set({ kind: 'success', text: wasMember ? 'Vous avez quitté le club.' : 'Votre demande a été annulée.' });
      // Un responsable qui quitte son club perd l'accès à « Gérer mon club ».
      if (wasMember) void this.auth.refresh();
    } catch (e) {
      this.notice.set({ kind: 'error', text: apiErrorMessage(e, 'L’action n’a pas pu être enregistrée.') });
    } finally {
      this.busy.set(false);
      this.confirmLeave.set(false);
      await this.load();
    }
  }
}