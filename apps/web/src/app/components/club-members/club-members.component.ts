import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { CAMPUS_TIMEZONE, MEMBERSHIP_ROLE_LABELS, type ApiErrorBody, type ClubMemberDto } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: CAMPUS_TIMEZONE });

/** US09 : membres du club (liste, promotion au rôle de responsable, retrait). */
@Component({
  selector: 'app-club-members',
  template: `
    <section class="card stack" aria-labelledby="members-title">
      <div class="section-head">
        <h2 id="members-title">Membres du club</h2>
        @if (!loading() && !loadError()) {
          <span class="badge">{{ members().length }} membre{{ members().length > 1 ? 's' : '' }}</span>
        }
      </div>

      @if (notice(); as n) {
        <p class="notice" [class.success]="n.kind === 'success'" [class.error]="n.kind === 'error'" role="status">
          {{ n.text }}
        </p>
      }

      @if (loading()) {
        <p class="hint">Chargement des membres…</p>
      } @else if (loadError()) {
        <p class="notice error" role="alert">{{ loadError() }}</p>
        <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
      } @else {
        <ul class="members">
          @for (m of members(); track m.id) {
            <li class="member">
              <div class="member-who">
                <strong>
                  {{ m.student.firstName }} {{ m.student.lastName }}
                  @if (isMe(m)) {
                    <span class="muted">(vous)</span>
                  }
                </strong>
                <small>{{ m.student.email }}</small>
                @if (studyDetails(m); as details) {
                  <small>{{ details }}</small>
                }
                <small class="muted">Membre depuis le {{ formatDate(m.joinedAt) }}</small>
              </div>
              <span class="role" [class.responsable]="m.role === 'responsable'">{{ roleLabels[m.role] }}</span>
              @if (!isMe(m)) {
                <div class="actions">
                  @if (m.role === 'membre') {
                    <button type="button" class="btn ghost small" [disabled]="busyId() !== null" (click)="promote(m)">
                      {{ busyId() === m.id ? 'Enregistrement…' : 'Promouvoir responsable' }}
                    </button>
                  }
                  <button type="button" class="btn ghost small danger" [disabled]="busyId() !== null" (click)="remove(m)">
                    Retirer
                  </button>
                </div>
              }
            </li>
          } @empty {
            <li class="none">Aucun membre pour le moment.</li>
          }
        </ul>
      }
    </section>
  `,
})
export class ClubMembersComponent {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  protected readonly roleLabels = MEMBERSHIP_ROLE_LABELS;

  readonly clubId = input.required<string>();
  /** Incrémenté par la page quand une demande est acceptée (US08) : la liste se recharge. */
  readonly refresh = input(0);

  protected readonly members = signal<ClubMemberDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly busyId = signal<string | null>(null);
  protected readonly notice = signal<{ kind: 'success' | 'error'; text: string } | null>(null);

  private lastLoad = 0;

  constructor() {
    effect(() => {
      this.clubId();
      this.refresh();
      untracked(() => void this.load());
    });
  }

  private get baseUrl(): string {
    return `${environment.apiUrl}/manage/clubs/${this.clubId()}/members`;
  }

  protected isMe(m: ClubMemberDto): boolean {
    return m.student.id === this.auth.user()?.id;
  }

  protected studyDetails(m: ClubMemberDto): string {
    return [m.student.filiere, m.student.niveau].filter((v) => !!v).join(' · ');
  }

  protected formatDate(iso: string): string {
    return dateFormat.format(new Date(iso));
  }

  async load(): Promise<void> {
    const load = ++this.lastLoad;
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const res = await firstValueFrom(this.http.get<{ members: ClubMemberDto[] }>(this.baseUrl));
      if (load === this.lastLoad) this.members.set(res.members);
    } catch {
      if (load === this.lastLoad) this.loadError.set('Impossible de charger les membres.');
    } finally {
      if (load === this.lastLoad) this.loading.set(false);
    }
  }

  protected async promote(m: ClubMemberDto): Promise<void> {
    const name = `${m.student.firstName} ${m.student.lastName}`;
    if (this.busyId() || !window.confirm(`Promouvoir ${name} responsable du club ? Il pourra gérer le club comme vous.`)) {
      return;
    }
    await this.run(m, async () => {
      await firstValueFrom(this.http.post(`${this.baseUrl}/${m.id}/promote`, {}));
      return `${name} est maintenant responsable du club.`;
    });
  }

  protected async remove(m: ClubMemberDto): Promise<void> {
    const name = `${m.student.firstName} ${m.student.lastName}`;
    if (this.busyId() || !window.confirm(`Retirer ${name} du club ? Il devra refaire une demande pour revenir.`)) {
      return;
    }
    await this.run(m, async () => {
      await firstValueFrom(this.http.delete(`${this.baseUrl}/${m.id}`));
      return `${name} a été retiré du club.`;
    });
  }

  /** Exécute l'action puis recharge la liste (ordre et rôles à jour). */
  private async run(m: ClubMemberDto, action: () => Promise<string>): Promise<void> {
    this.busyId.set(m.id);
    this.notice.set(null);
    try {
      this.notice.set({ kind: 'success', text: await action() });
    } catch (e) {
      const body = (e as HttpErrorResponse).error as ApiErrorBody | undefined;
      this.notice.set({ kind: 'error', text: body?.error?.message ?? 'L’action n’a pas pu être enregistrée.' });
    } finally {
      this.busyId.set(null);
      void this.load();
    }
  }
}
