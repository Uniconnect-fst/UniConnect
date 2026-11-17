import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CLUB_CATEGORY_LABELS, can, type Action, type HomeDto } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EventListComponent } from '../../components/event-list/event-list.component';
import { AuthService } from '../../core/services/auth.service';

/** US06 : page d'accueil — clubs ayant le plus de membres, prochains événements, liens vers l'annuaire et l'agenda. */
@Component({
  selector: 'app-home-page',
  imports: [RouterLink, EventListComponent],
  template: `
    <section class="page wide">
      <div class="front">
        <div class="front-lead">
          <p class="eyebrow">La vie associative du campus</p>
          @if (auth.user(); as user) {
            <h1>Bonjour {{ user.firstName || 'et bienvenue' }}, <em>quoi de neuf sur le campus ?</em></h1>
          } @else {
            <h1><span>Votre campus.</span> <span>Vos clubs.</span> <em>Votre communauté.</em></h1>
          }
          <p class="lead">
            Les clubs étudiants, leurs annonces et leurs événements ne sont plus éparpillés entre groupes
            de messagerie et affiches de couloir : tout est ici.
          </p>
          <div class="actions">
            <a routerLink="/clubs" class="btn primary large">Parcourir l’annuaire des clubs</a>
            @if (!auth.isAuthenticated()) {
              <a routerLink="/inscription" class="btn link">Créer un compte étudiant</a>
            }
            @if (allowed('nav:mon-espace')) {
              <a routerLink="/mon-espace" class="btn link">Ouvrir mon espace</a>
            }
            @if (allowed('nav:gerer-club')) {
              <a routerLink="/gerer-mon-club" class="btn link">Gérer mon club</a>
            }
            @if (allowed('nav:administration')) {
              <a routerLink="/administration/clubs/nouveau" class="btn link">Créer un club</a>
            }
          </div>
        </div>

        <aside class="front-programme" aria-labelledby="events-title">
          <div class="section-head">
            <h2 id="events-title">À l’affiche</h2>
            <a routerLink="/evenements" class="more">Tout l’agenda</a>
          </div>
          @if (loading()) {
            <div class="stack" aria-hidden="true">
              <div class="skeleton row-skeleton"></div>
              <div class="skeleton row-skeleton"></div>
            </div>
          } @else if (error()) {
            <p class="notice error" role="alert">
              Le programme n’a pas pu être chargé.
              <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
            </p>
          } @else if (data(); as d) {
            @if (d.upcomingEvents.length > 0) {
              <app-event-list [events]="d.upcomingEvents" />
            } @else {
              <p class="hint">
                Aucun événement public n’est annoncé pour le moment. Les clubs publient ici leurs prochains rendez-vous.
              </p>
            }
          }
        </aside>
      </div>

      <section class="stack" aria-labelledby="featured-title">
        <div class="section-head">
          <h2 id="featured-title">Les clubs les plus suivis</h2>
          <a routerLink="/clubs" class="more">Tous les clubs</a>
        </div>
        @if (loading()) {
          <div class="stack" aria-hidden="true">
            <div class="skeleton row-skeleton"></div>
          </div>
        } @else if (data(); as d) {
          @if (d.featuredClubs.length > 0) {
            <ol class="ranking">
              @for (club of d.featuredClubs; track club.id; let i = $index) {
                <li [attr.data-category]="club.category">
                  <a [routerLink]="['/clubs', club.slug]">
                    <span class="rank-n" aria-hidden="true">{{ i + 1 }}</span>
                    <span class="rank-body">
                      <span class="rank-name">{{ club.name }}</span>
                      <span class="chip category">{{ categoryLabels[club.category] }}</span>
                    </span>
                    <span class="rank-meta">{{ club.memberCount }} {{ club.memberCount > 1 ? 'membres' : 'membre' }}</span>
                  </a>
                </li>
              }
            </ol>
          } @else {
            <div class="card empty">
              <p><strong>Aucun club n’est encore ouvert.</strong></p>
              <p>Dès que l’administration crée un club, il apparaît dans ce classement.</p>
            </div>
          }
        }
      </section>
    </section>
  `,
})
export class HomePage {
  private readonly http = inject(HttpClient);
  protected readonly auth = inject(AuthService);
  protected readonly categoryLabels = CLUB_CATEGORY_LABELS;
  protected allowed = (action: Action): boolean => can(this.auth.user(), action);

  protected readonly data = signal<HomeDto | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    try {
      this.data.set(await firstValueFrom(this.http.get<HomeDto>(`${environment.apiUrl}/home`)));
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }
}