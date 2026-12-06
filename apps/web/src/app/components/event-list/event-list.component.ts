import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AgendaEventDto, EventDto } from '@uniconnect/shared';
import {
  availabilityLabel,
  eventDay,
  eventMonth,
  formatEventDate,
  registrationClosed,
  remainingPlaces,
} from '../../pages/events/event-format';

/** Liste d'événements (accueil, page d'un club, Mon espace) : date, lieu, places, lien vers le détail. */
@Component({
  selector: 'app-event-list',
  imports: [RouterLink],
  template: `
    <ul class="agenda">
      @for (e of events(); track e.id) {
        <li class="card agenda-item event-row" [class.cancelled]="e.status === 'annule'">
          <div class="date-block" aria-hidden="true">
            <span>{{ day(e.startsAt) }}</span>
            <small>{{ month(e.startsAt) }}</small>
          </div>
          <div class="post-head">
            <a class="agenda-title" [routerLink]="['/evenements', e.id]">{{ e.title }}</a>
            <small class="muted">{{ formatDate(e.startsAt) }} · {{ e.location }}</small>
            @if (clubOf(e); as club) {
              <small class="muted">
                Organisé par <a class="quiet-link" [routerLink]="['/clubs', club.slug]">{{ club.name }}</a>
              </small>
            }
          </div>
          <div class="agenda-tags">
            @if (e.status === 'annule') {
              <span class="badge warn">Annulé</span>
            } @else {
              <span class="badge" [class.warn]="remaining(e) === 0" [class.pending]="closed(e) && remaining(e) > 0">{{ places(e) }}</span>
            }
            @if (e.visibility === 'membres') {
              <span class="badge">Membres uniquement</span>
            }
            @if (e.isHidden) {
              <span class="badge warn">Masqué par l’administration</span>
            }
          </div>
        </li>
      }
    </ul>
  `,
})
export class EventListComponent {
  readonly events = input.required<readonly (EventDto | AgendaEventDto)[]>();

  protected readonly day = eventDay;
  protected readonly month = eventMonth;
  protected readonly formatDate = formatEventDate;
  protected readonly remaining = remainingPlaces;
  protected readonly places = availabilityLabel;
  protected readonly closed = registrationClosed;
  protected readonly clubOf = (e: EventDto | AgendaEventDto) => ('club' in e ? e.club : null);
}