import { Component, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDateTime } from '../../core/format';
import { NotificationService } from '../../core/services/notification.service';

/** US25 : notifications dans l'application (décision sur une demande d'adhésion, nouveaux événements de mes clubs). */
@Component({
  selector: 'app-notifications-page',
  imports: [RouterLink],
  template: `
    <section class="page">
      <header class="page-head">
        <h1>Notifications</h1>
        <p class="muted">Les décisions sur vos demandes d’adhésion et les nouveaux événements de vos clubs, sur les 30 derniers jours. Vous les recevez aussi par e-mail.</p>
      </header>

      @if (!service.loaded()) {
        <div class="stack" aria-hidden="true">
          <div class="skeleton row-skeleton"></div>
          <div class="skeleton row-skeleton"></div>
        </div>
      } @else if (service.error()) {
        <p class="notice error" role="alert">Impossible de charger vos notifications.</p>
        <button type="button" class="btn ghost small" (click)="service.load()">Réessayer</button>
      } @else if (service.items().length === 0) {
        <div class="card empty">
          <p><strong>Aucune notification pour le moment</strong></p>
          <p class="muted">Vous serez prévenu ici et par e-mail quand une demande d’adhésion sera traitée ou qu’un de vos clubs publiera un événement.</p>
          <div class="actions"><a routerLink="/clubs" class="btn primary small">Découvrir les clubs</a></div>
        </div>
      } @else {
        <ul class="notifs">
          @for (n of service.items(); track n.id) {
            <li>
              <a class="notif" [class.is-new]="isNew(n.createdAt)" [routerLink]="n.link">
                <span class="notif-dot" aria-hidden="true"></span>
                <span class="notif-body">
                  <strong>{{ n.title }}</strong>
                  <span>{{ n.body }}</span>
                  <small class="muted">{{ formatDateTime(n.createdAt) }}</small>
                </span>
                @if (isNew(n.createdAt)) {
                  <span class="badge">Nouveau</span>
                }
              </a>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class NotificationsPage {
  protected readonly service = inject(NotificationService);
  protected readonly formatDateTime = formatDateTime;
  /** Dernière consultation avant l'ouverture de la page : sert à repérer les nouveautés. */
  private readonly previousVisit = signal(this.service.lastSeen());

  constructor() {
    void this.service.load().then(() => this.service.markAllRead());
    effect(() => {
      // Après un rechargement automatique, ce qui arrive pendant la visite reste marqué comme lu.
      this.service.items();
      untracked(() => this.service.markAllRead());
    });
  }

  protected isNew(createdAt: string): boolean {
    return Date.parse(createdAt) > this.previousVisit();
  }
}
