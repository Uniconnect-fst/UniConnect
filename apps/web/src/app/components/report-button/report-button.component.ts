import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  REPORT_REASON_LABELS,
  REPORT_REASONS,
  REPORT_TARGET_LABELS,
  reportInputSchema,
  type ApiErrorBody,
  type ReportReason,
  type ReportTargetType,
} from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

let nextId = 0;

/**
 * US21 : bouton « Signaler » d'une annonce, d'un événement ou d'un club, avec son formulaire (motif + commentaire).
 * À placer à côté du contenu : `<app-report-button targetType="post" [targetId]="post.id" />`.
 */
@Component({
  selector: 'app-report-button',
  imports: [FormsModule],
  template: `
    @if (state() === 'done') {
      <p class="report-done" role="status">{{ doneMessage() }}</p>
    } @else if (state() === 'closed') {
      <button type="button" class="btn ghost small" (click)="open()">Signaler</button>
    } @else {
      <form class="report-form" (ngSubmit)="submit()" novalidate>
        <fieldset class="field">
          <legend>Signaler {{ targetLabels[targetType()] }}</legend>
          <div class="choices column">
            @for (r of reasons; track r) {
              <label class="choice">
                <input type="radio" [name]="'reason-' + uid" [value]="r" [checked]="reason() === r" (change)="reason.set(r)" />
                {{ reasonLabels[r] }}
              </label>
            }
          </div>
        </fieldset>
        <div class="field">
          <label [for]="'report-comment-' + uid">
            Commentaire
            <span class="muted">{{ reason() === 'autre' ? '(obligatoire)' : '(facultatif)' }}</span>
          </label>
          <textarea
            [id]="'report-comment-' + uid"
            name="comment"
            rows="3"
            maxlength="1000"
            placeholder="Expliquez en quelques mots ce qui pose problème."
            [ngModel]="comment()"
            (ngModelChange)="comment.set($event)"
          ></textarea>
        </div>
        @if (error()) {
          <p class="notice error" role="alert">{{ error() }}</p>
        }
        <div class="actions">
          <button type="submit" class="btn primary small" [disabled]="busy()">
            {{ busy() ? 'Envoi…' : 'Envoyer le signalement' }}
          </button>
          <button type="button" class="btn ghost small" [disabled]="busy()" (click)="close()">Annuler</button>
        </div>
      </form>
    }
  `,
})
export class ReportButtonComponent {
  private readonly http = inject(HttpClient);
  protected readonly uid = nextId++;
  protected readonly reasons = REPORT_REASONS;
  protected readonly reasonLabels = REPORT_REASON_LABELS;
  protected readonly targetLabels = REPORT_TARGET_LABELS;

  readonly targetType = input.required<ReportTargetType>();
  readonly targetId = input.required<string>();

  protected readonly state = signal<'closed' | 'open' | 'done'>('closed');
  protected readonly reason = signal<ReportReason | null>(null);
  protected readonly comment = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly doneMessage = signal('');

  protected open(): void {
    this.state.set('open');
  }

  protected close(): void {
    this.state.set('closed');
    this.reason.set(null);
    this.comment.set('');
    this.error.set(null);
  }

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    const parsed = reportInputSchema.safeParse({
      targetType: this.targetType(),
      targetId: this.targetId(),
      reason: this.reason() ?? undefined,
      comment: this.comment(),
    });
    if (!parsed.success) {
      this.error.set(parsed.error.issues[0]?.message ?? 'Signalement invalide.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.http.post(`${environment.apiUrl}/reports`, parsed.data));
      this.finish('Merci, votre signalement a été transmis à l’administration.');
    } catch (e) {
      const err = e as HttpErrorResponse;
      const body = err.error as ApiErrorBody | undefined;
      // Déjà signalé : le résultat voulu est atteint, on le dit simplement.
      if (err.status === 409) this.finish(body?.error?.message ?? 'Vous avez déjà signalé ce contenu.');
      else this.error.set(body?.error?.message ?? 'Le signalement n’a pas pu être envoyé. Réessayez.');
    } finally {
      this.busy.set(false);
    }
  }

  private finish(message: string): void {
    this.doneMessage.set(message);
    this.state.set('done');
  }
}
