import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import type { AgendaEventDto, AgendaPageDto } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EventListComponent } from '../../components/event-list/event-list.component';

/** Faculté des Sciences de Tunis (FST), campus universitaire d'El Manar — position relevée sur OpenStreetMap. */
export const FST = { name: 'Faculté des Sciences de Tunis', lat: 36.8338481, lon: 10.1465992 } as const;

const BBOX = '10.1405,36.8295,10.1525,36.8378';
export const FST_EMBED_URL = `https://www.openstreetmap.org/export/embed.html?bbox=${BBOX}&layer=mapnik&marker=${FST.lat}%2C${FST.lon}`;
export const FST_OSM_URL = `https://www.openstreetmap.org/?mlat=${FST.lat}&mlon=${FST.lon}#map=17/${FST.lat}/${FST.lon}`;
export const FST_ROUTE_URL = `https://www.openstreetmap.org/directions?to=${FST.lat}%2C${FST.lon}`;

/** Carte du campus : où se trouve la faculté, et où ont lieu les prochains événements. */
@Component({
  selector: 'app-campus-map-page',
  imports: [RouterLink, EventListComponent],
  template: `
    <section class="page wide">
      <header class="page-head">
        <h1>Carte du campus</h1>
        <p class="muted">La Faculté des Sciences de Tunis, au cœur du campus universitaire d’El Manar.</p>
      </header>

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
          <p class="hint">Les salles et amphithéâtres sont indiqués dans chaque événement (« Amphi A », « Salle B204 »…).</p>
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
          <app-event-list [events]="events()" />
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
  protected readonly osmUrl = FST_OSM_URL;
  protected readonly routeUrl = FST_ROUTE_URL;
  /** Adresse constante (aucune donnée de l'utilisateur) : sûre à déclarer de confiance pour l'iframe. */
  protected readonly embedUrl: SafeResourceUrl = inject(DomSanitizer).bypassSecurityTrustResourceUrl(FST_EMBED_URL);

  protected readonly events = signal<AgendaEventDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const res = await firstValueFrom(this.http.get<AgendaPageDto>(`${environment.apiUrl}/events`, { params: { page: 1 } }));
      this.events.set(res.events.slice(0, 5));
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }
}
