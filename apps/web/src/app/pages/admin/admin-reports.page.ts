import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import {
  REPORT_DECISION_LABELS,
  REPORT_REASON_LABELS,
  REPORT_TARGET_TYPE_LABELS,
  type ApiErrorBody,
  type ReportDecision,
  type ReportDecisionResultDto,
  type ReportQueueItemDto,
} from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AdminNavComponent } from './admin-nav.component';

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' });

/** US22 : file des signalements ouverts et décisions de l'administration. */
@Component({
  selector: 'app-admin-reports-page',
  imports: [AdminNavComponent],
  template: `
    <section class="page">
      <header class="page-head">
        <p class="eyebrow">Administration</p>
        <h1>Signalements</h1>
        <p class="muted">Signalements ouverts, du plus ancien au plus récent.</p>
        <app-admin-nav />
      </header>

      @if (notice()) {
        <p class="notice success" role="status">{{ notice() }}</p>
      }
      @if (error()) {
        <p class="notice error" role="alert">{{ error() }}</p>
      }

      @if (loading()) {
        <p class="muted">Chargement des signalements…</p>
      } @else if (reports().length === 0) {
        <div class="card empty">
          <strong>Aucun signalement en attente</strong>
          <span class="muted">Les nouveaux signalements des utilisateurs apparaîtront ici.</span>
        </div>
      } @else {
        <ul class="reports">
          @for (r of reports(); track r.id) {
            <li class="card report">
              <div class="report-head">
                <span class="badge">{{ targetTypeLabels[r.target.type] }}</span>
                @if (r.target.title !== null) {
                  <strong>{{ r.target.title }}</strong>
                } @else {
                  <strong class="muted">Contenu supprimé</strong>
                }
                @if (r.target.isHidden) {
                  <span class="badge warn">{{ r.target.type === 'club' ? 'Désactivé' : 'Masqué' }}</span>
                }
              </div>
              <p class="report-meta muted">
                @if (r.target.clubName && r.target.type !== 'club') {
                  {{ r.target.clubName }} ·
                }
                @if (r.target.author) {
                  Publié par {{ r.target.author.firstName }} {{ r.target.author.lastName }}
                }
              </p>
              <dl class="report-details">
                <dt>Motif</dt>
                <dd>{{ reasonLabels[r.reason] }}</dd>
                @if (r.comment) {
                  <dt>Commentaire</dt>
                  <dd class="report-comment">{{ r.comment }}</dd>
                }
                <dt>Signalé par</dt>
                <dd>
                  @if (r.reporter) {
                    {{ r.reporter.firstName }} {{ r.reporter.lastName }} ({{ r.reporter.email }})
                  } @else {
                    Compte supprimé
                  }
                  · le {{ formatDate(r.createdAt) }}
                </dd>
              </dl>
              <div class="actions">
                <button
                  type="button"
                  class="btn primary small"
                  [disabled]="busy() || r.target.title === null || r.target.isHidden"
                  (click)="decide(r, 'masquer')"
                >
                  {{ decisionLabels.masquer }}
                </button>
                <button type="button" class="btn ghost small" [disabled]="busy()" (click)="decide(r, 'ignorer')">
                  {{ decisionLabels.ignorer }}
                </button>
                @if (r.target.author) {
                  <button type="button" class="btn ghost small danger" [disabled]="busy()" (click)="decide(r, 'suspendre')">
                    {{ decisionLabels.suspendre }}
                  </button>
                }
              </div>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class AdminReportsPage {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/admin/reports`;
  protected readonly reasonLabels = REPORT_REASON_LABELS;
  protected readonly targetTypeLabels = REPORT_TARGET_TYPE_LABELS;
  protected readonly decisionLabels = REPORT_DECISION_LABELS;

  protected readonly reports = signal<ReportQueueItemDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  protected formatDate(iso: string): string {
    return dateFormat.format(new Date(iso));
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const res = await firstValueFrom(this.http.get<{ reports: ReportQueueItemDto[] }>(this.url));
      this.reports.set(res.reports);
      this.error.set(null);
    } catch (e) {
      this.error.set(messageOf(e, 'Impossible de charger les signalements.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected async decide(report: ReportQueueItemDto, decision: ReportDecision): Promise<void> {
    if (this.busy()) return;
    if (decision === 'suspendre') {
      const a = report.target.author!;
      const ok = window.confirm(
        `Suspendre le compte de ${a.firstName} ${a.lastName} ? Son contenu sera masqué et il ne pourra plus se connecter.`,
      );
      if (!ok) return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const res = await firstValueFrom(
        this.http.post<ReportDecisionResultDto>(`${this.url}/${report.id}/decision`, { decision }),
      );
      // La décision porte sur le contenu : ses autres signalements ouverts sont clos aussi.
      const closed = new Set(res.closedReportIds);
      this.reports.update((list) => list.filter((r) => !closed.has(r.id)));
      this.notice.set(noticeFor(decision, closed.size));
    } catch (e) {
      // Déjà traité ailleurs : on recharge la file pour l'aligner, puis on explique pourquoi.
      if ((e as HttpErrorResponse).status === 409) await this.load();
      this.error.set(messageOf(e, 'La décision n’a pas pu être enregistrée. Réessayez.'));
    } finally {
      this.busy.set(false);
    }
  }
}

function noticeFor(decision: ReportDecision, closed: number): string {
  const what = {
    masquer: 'Le contenu a été masqué.',
    ignorer: 'Le signalement a été ignoré.',
    suspendre: 'L’auteur a été suspendu et son contenu masqué.',
  }[decision];
  return closed > 1 ? `${what} ${closed} signalements de ce contenu ont été clos.` : what;
}

function messageOf(e: unknown, fallback: string): string {
  const body = (e as HttpErrorResponse).error as ApiErrorBody | undefined;
  return body?.error?.message ?? fallback;
}
