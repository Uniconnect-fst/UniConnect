import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { normalizeSearch, type AgendaEventDto, type AgendaPageDto } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EventListComponent } from '../../components/event-list/event-list.component';
import { CAMPUS_PLACES, PLAN_SIZE, type CampusPlace } from './campus-places';

/** Faculté des Sciences de Tunis (FST), campus universitaire d'El Manar — position relevée sur OpenStreetMap. */
export const FST = { name: 'Faculté des Sciences de Tunis', lat: 36.8338481, lon: 10.1465992 } as const;

const BBOX = '10.1405,36.8295,10.1525,36.8378';
export const FST_EMBED_URL = `https://www.openstreetmap.org/export/embed.html?bbox=${BBOX}&layer=mapnik&marker=${FST.lat}%2C${FST.lon}`;
export const FST_OSM_URL = `https://www.openstreetmap.org/?mlat=${FST.lat}&mlon=${FST.lon}#map=17/${FST.lat}/${FST.lon}`;
export const FST_ROUTE_URL = `https://www.openstreetmap.org/directions?to=${FST.lat}%2C${FST.lon}`;

/** Carte du campus : plan des bâtiments de la faculté, situation dans la ville et lieux des événements. */
@Component({
  selector: 'app-campus-map-page',
  imports: [RouterLink, EventListComponent],
  template: `
    <section class="page wide">
      <header class="page-head">
        <h1>Carte du campus</h1>
        <p class="muted">Les bâtiments de la Faculté des Sciences de Tunis : choisissez un lieu pour voir les événements qui s’y tiennent.</p>
      </header>

      <div class="map-layout">
        <figure class="plan">
          <div class="plan-canvas">
            <img
              src="campus/fst-plan.png"
              [attr.width]="size.width"
              [attr.height]="size.height"
              alt="Plan des bâtiments de la Faculté des Sciences de Tunis"
            />
            @for (p of places; track p.id; let i = $index) {
              <button
                type="button"
                class="pin"
                [class.active]="selected()?.id === p.id"
                [style.left.%]="(p.x / size.width) * 100"
                [style.top.%]="(p.y / size.height) * 100"
                [attr.aria-label]="p.name"
                [attr.aria-pressed]="selected()?.id === p.id"
                [title]="p.name"
                (click)="select(p)"
              >
                {{ i + 1 }}
              </button>
            }
          </div>
          <figcaption class="hint">Fond de carte © contributeurs <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>.</figcaption>
        </figure>

        <aside class="stack">
          <section class="side-card" aria-labelledby="places-title">
            <p class="side-eyebrow" id="places-title">Lieux du campus</p>
            <ol class="place-list">
              @for (p of places; track p.id; let i = $index) {
                <li>
                  <button type="button" class="place" [class.active]="selected()?.id === p.id" (click)="select(p)">
                    <span class="place-n">{{ i + 1 }}</span>
                    <span class="place-name">{{ p.name }}</span>
                    <small class="muted">{{ p.kind }}</small>
                  </button>
                </li>
              }
            </ol>
          </section>

          @if (selected(); as place) {
            <section class="side-card" aria-labelledby="selected-title" aria-live="polite">
              <p class="side-eyebrow">{{ place.kind }}</p>
              <h2 id="selected-title" class="side-event">{{ place.name }}</h2>
              @if (eventsHere().length > 0) {
                <p class="muted">Événements prévus ici :</p>
                <app-event-list [events]="eventsHere()" />
              } @else if (!loading() && !error()) {
                <p class="hint">Aucun événement prévu à cet endroit pour le moment.</p>
              }
            </section>
          }
        </aside>
      </div>

      <div class="map-layout">
        <div class="map-frame">
          <iframe
            title="Carte OpenStreetMap : Faculté des Sciences de Tunis"
            [src]="embedUrl"
            loading="lazy"
            referrerpolicy="no-referrer"
          ></iframe>
        </div>
        <aside class="stack">
          <section class="side-card" aria-labelledby="place-title">
            <p class="side-eyebrow">Où nous trouver</p>
            <h2 id="place-title" class="side-event">{{ place.name }}</h2>
            <p class="muted">Campus universitaire d’El Manar, 2092 Tunis</p>
            <a class="btn tint small" [href]="routeUrl" target="_blank" rel="noopener noreferrer">Itinéraire</a>
            <a class="btn ghost small" [href]="osmUrl" target="_blank" rel="noopener noreferrer">Ouvrir dans OpenStreetMap</a>
          </section>
        </aside>
      </div>

      <section class="stack" aria-labelledby="where-title">
        <div class="section-head">
          <h2 id="where-title">Où se passent les prochains événements</h2>
          <a routerLink="/evenements" class="more">Tous les événements</a>
        </div>
        @if (loading()) {
          <div class="skeleton row-skeleton" aria-hidden="true"></div>
        } @else if (error()) {
          <p class="hint">Les événements n’ont pas pu être chargés pour le moment.</p>
        } @else if (events().length > 0) {
          <app-event-list [events]="events().slice(0, 5)" />
        } @else {
          <p class="hint">Aucun événement à venir pour le moment.</p>
        }
      </section>
    </section>
  `,
})
export class CampusMapPage {
  private readonly http = inject(HttpClient);
  protected readonly place = FST;
  protected readonly places = CAMPUS_PLACES;
  protected readonly size = PLAN_SIZE;
  protected readonly osmUrl = FST_OSM_URL;
  protected readonly routeUrl = FST_ROUTE_URL;
  /** Adresse constante (aucune donnée de l'utilisateur) : sûre à déclarer de confiance pour l'iframe. */
  protected readonly embedUrl: SafeResourceUrl = inject(DomSanitizer).bypassSecurityTrustResourceUrl(FST_EMBED_URL);

  protected readonly events = signal<AgendaEventDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly selected = signal<CampusPlace | null>(null);

  /** Événements à venir dont le lieu correspond au lieu choisi (sans tenir compte des accents ni de la casse). */
  protected readonly eventsHere = computed(() => {
    const place = this.selected();
    if (!place) return [];
    return this.events().filter((e) => {
      const where = ` ${normalizeSearch(e.location)} `;
      return place.aliases.some((a) => where.includes(` ${normalizeSearch(a)}`.trimEnd()));
    });
  });

  constructor() {
    void this.load();
  }

  protected select(place: CampusPlace): void {
    this.selected.update((current) => (current?.id === place.id ? null : place));
  }

  private async load(): Promise<void> {
    try {
      const res = await firstValueFrom(this.http.get<AgendaPageDto>(`${environment.apiUrl}/events`, { params: { page: 1 } }));
      this.events.set(res.events);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }
}
