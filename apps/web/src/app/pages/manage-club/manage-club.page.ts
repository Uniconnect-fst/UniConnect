import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CLUB_CATEGORY_LABELS, type ClubDto, type MembershipRequestDto } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ClubEventsComponent } from '../../components/club-events/club-events.component';
import { ClubMembersComponent } from '../../components/club-members/club-members.component';
import { ClubProfileComponent } from '../../components/club-profile/club-profile.component';
import { ClubPostsComponent } from '../../components/club-posts/club-posts.component';
import { ClubStatsComponent } from '../../components/club-stats/club-stats.component';
import { apiErrorMessage, formatDateTime, httpStatus, studyDetails } from '../../core/format';

type Decision = 'accepte' | 'refuse';

/** « Gérer mon club » — US08 : demandes d'adhésion ; US09 : membres ; US10 : annonces ; US11 : événements du club ; US15 : profil du club ; US28 : statistiques. */
@Component({
  selector: 'app-manage-club-page',
  imports: [RouterLink, ClubEventsComponent, ClubMembersComponent, ClubPostsComponent, ClubProfileComponent, ClubStatsComponent],
  template: `
    <section class="page">
      <header class="page-head">
        <p class="eyebrow">Gérer mon club</p>
        <h1>{{ club()?.name ?? 'Mes clubs' }}</h1>
        @if (club(); as c) {
          <p class="muted">{{ categoryLabels[c.category] }} · <a [routerLink]="['/clubs', c.slug]">Voir la page publique du club</a></p>
        }
      </header>

      @if (clubsError()) {
        <p class="notice error" role="alert">{{ clubsError() }}</p>
      } @else if (clubs().length > 1) {
        <div class="field">
          <label for="club-select">Club</label>
          <select id="club-select" [value]="clubId()" (change)="selectClub($any($event.target).value)">
            @for (c of clubs(); track c.id) {
              <option [value]="c.id">{{ c.name }}</option>
            }
          </select>
        </div>
      }

      @if (club()) {
        <section class="card stack" aria-labelledby="requests-title">
          <div class="section-head">
            <h2 id="requests-title">Demandes d’adhésion</h2>
            @if (!loading() && !requestsError()) {
              <span class="badge">{{ requests().length }} en attente</span>
            }
          </div>

          @if (notice(); as n) {
            <p class="notice" [class.success]="n.kind === 'success'" [class.error]="n.kind === 'error'" role="status">
              {{ n.text }}
            </p>
          }

          @if (loading()) {
            <p class="hint">Chargement des demandes…</p>
          } @else if (requestsError()) {
            <p class="notice error" role="alert">{{ requestsError() }}</p>
            <button type="button" class="btn ghost small" (click)="loadRequests()">Réessayer</button>
          } @else {
            <ul class="requests">
              @for (r of requests(); track r.id) {
                <li class="request">
                  <div class="request-who">
                    @if (r.student.avatarUrl; as photo) {
                      <span class="avatar"><img [src]="photo" alt="" /></span>
                    }
                    <strong>{{ r.student.firstName }} {{ r.student.lastName }}</strong>
                    <small>{{ r.student.email }}</small>
                    @if (studyDetails(r.student); as details) {
                      <small>{{ details }}</small>
                    }
                    @if (r.student.bio; as bio) {
                      <p class="bio">{{ bio }}</p>
                    }
                    <small class="muted">Demande envoyée le {{ formatDate(r.createdAt) }}</small>
                  </div>
                  @if (r.message) {
                    <blockquote class="request-message">{{ r.message }}</blockquote>
                  } @else {
                    <p class="hint">Aucun message.</p>
                  }
                  <div class="actions">
                    <button
                      type="button"
                      class="btn primary small"
                      [disabled]="busyId() !== null"
                      (click)="decide(r, 'accepte')"
                    >
                      {{ busyId() === r.id ? 'Enregistrement…' : 'Accepter' }}
                    </button>
                    <button
                      type="button"
                      class="btn ghost small"
                      [disabled]="busyId() !== null"
                      (click)="decide(r, 'refuse')"
                    >
                      Refuser
                    </button>
                  </div>
                </li>
              } @empty {
                <li class="none">Aucune demande en attente pour le moment.</li>
              }
            </ul>
          }
        </section>

        <app-club-profile [clubId]="club()!.id" (saved)="profileSaved($event)" />

        <app-club-stats [clubId]="club()!.id" [refresh]="membersRefresh()" />

        <app-club-members [clubId]="club()!.id" [refresh]="membersRefresh()" />

        <app-club-posts [clubId]="club()!.id" />

        <app-club-events [clubId]="club()!.id" />
      } @else if (!clubsError() && clubsLoaded()) {
        <div class="card empty">
          <p>Vous ne gérez aucun club pour le moment.</p>
        </div>
      }
    </section>
  `,
})
export class ManageClubPage {
  private readonly http = inject(HttpClient);
  protected readonly categoryLabels = CLUB_CATEGORY_LABELS;

  protected readonly clubs = signal<ClubDto[]>([]);
  protected readonly clubsLoaded = signal(false);
  protected readonly clubsError = signal<string | null>(null);
  protected readonly clubId = signal<string | null>(null);
  protected readonly club = computed(() => this.clubs().find((c) => c.id === this.clubId()) ?? null);

  protected readonly requests = signal<MembershipRequestDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly requestsError = signal<string | null>(null);
  protected readonly busyId = signal<string | null>(null);
  protected readonly notice = signal<{ kind: 'success' | 'error'; text: string } | null>(null);
  /** US09 : la liste des membres se recharge après chaque demande acceptée. */
  protected readonly membersRefresh = signal(0);

  private lastLoad = 0;

  constructor() {
    void this.loadClubs();
  }

  protected readonly studyDetails = studyDetails;
  protected readonly formatDate = formatDateTime;

  protected selectClub(id: string): void {
    this.clubId.set(id);
    this.notice.set(null);
    void this.loadRequests();
  }

  /** US15 : l'en-tête reprend aussitôt la nouvelle catégorie. */
  protected profileSaved(saved: ClubDto): void {
    this.clubs.update((list) => list.map((c) => (c.id === saved.id ? { ...c, category: saved.category, description: saved.description } : c)));
  }

  private async loadClubs(): Promise<void> {
    try {
      const res = await firstValueFrom(this.http.get<{ clubs: ClubDto[] }>(`${environment.apiUrl}/manage/clubs`));
      this.clubs.set(res.clubs);
      if (res.clubs.length > 0) this.selectClub(res.clubs[0]!.id);
    } catch {
      this.clubsError.set('Impossible de charger vos clubs. Réessayez dans un instant.');
    } finally {
      this.clubsLoaded.set(true);
    }
  }

  async loadRequests(): Promise<void> {
    const clubId = this.clubId();
    if (!clubId) return;
    const load = ++this.lastLoad;
    this.loading.set(true);
    this.requestsError.set(null);
    try {
      const res = await firstValueFrom(
        this.http.get<{ requests: MembershipRequestDto[] }>(`${environment.apiUrl}/manage/clubs/${clubId}/requests`),
      );
      if (load === this.lastLoad) this.requests.set(res.requests);
    } catch {
      if (load === this.lastLoad) this.requestsError.set('Impossible de charger les demandes.');
    } finally {
      if (load === this.lastLoad) this.loading.set(false);
    }
  }

  protected async decide(r: MembershipRequestDto, decision: Decision): Promise<void> {
    const clubId = this.clubId();
    if (!clubId || this.busyId()) return;
    this.busyId.set(r.id);
    this.notice.set(null);
    const name = `${r.student.firstName} ${r.student.lastName}`;
    try {
      await firstValueFrom(
        this.http.post(`${environment.apiUrl}/manage/clubs/${clubId}/requests/${r.id}/decision`, { decision }),
      );
      this.requests.update((list) => list.filter((x) => x.id !== r.id));
      if (decision === 'accepte') this.membersRefresh.update((n) => n + 1);
      const text = decision === 'accepte' ? `${name} est maintenant membre du club.` : `La demande de ${name} a été refusée.`;
      this.notice.set({ kind: 'success', text });
    } catch (e) {
      this.notice.set({ kind: 'error', text: apiErrorMessage(e, 'La décision n’a pas pu être enregistrée.') });
      // Demande déjà traitée (par un autre responsable) ou disparue : on rafraîchit la liste.
      if ([404, 409].includes(httpStatus(e))) void this.loadRequests();
    } finally {
      this.busyId.set(null);
    }
  }
}
