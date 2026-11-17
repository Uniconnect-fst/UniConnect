import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { can, type Action, type HomeDto } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ClubCardComponent } from '../../components/club-card/club-card.component';
import { EventListComponent } from '../../components/event-list/event-list.component';
import { AuthService } from '../../core/services/auth.service';

/** US06 : page d'accueil — clubs en vedette, prochains événements, liens vers l'annuaire et l'agenda. */
@Component({
  selector: 'app-home-page',
  imports: [RouterLink, ClubCardComponent, EventListComponent],
  template: `
    <section class="page wide">
      <div class="hero">
        <p class="eyebrow">La vie associative du campus</p>
        @if (auth.user(); as user) {
          <h1>Bonjour {{ user.firstName || 'et bienvenue' }} 👋</h1>
        } @else {
          <h1>Votre campus. Vos clubs. <span class="accent">Votre communauté.</span></h1>
        }
        <p class="lead">
          Découvrez les clubs, rejoignez-les et inscrivez-vous à leurs événements, au même endroit.
        </p>
        <div class="actions">
          <a routerLink="/clubs" class="btn primary large">Découvrir les clubs</a>
          <a routerLink="/evenements" class="btn ghost large">Voir l’agenda</a>
          @if (!auth.isAuthenticated()) {
            <a routerLink="/inscription" class="btn link">Créer un compte →</a>
          }
          @if (allowed('nav:administration')) {
            <a routerLink="/administration/clubs/nouveau" class="btn link">Créer un club →</a>
          }
          @if (allowed('nav:gerer-club')) {
            <a routerLink="/gerer-mon-club" class="btn link">Gérer mon club →</a>
          }
        </div>
      </div>

      @if (error()) {
        <p class="notice error" role="alert">
          Impossible de charger les clubs et les événements.
          <button type="button" class="btn ghost small" (click)="load()">Réessayer</button>
        </p>
      }

      <section class="stack" aria-labelledby="featured-title">
        <div class="section-head">
          <h2 id="featured-title">Clubs en vedette</h2>
          <a routerLink="/clubs" class="more">Tous les clubs →</a>
        </div>
        @if (loading()) {
          <div class="club-grid" aria-hidden="true">
            @for (i of [1, 2, 3]; track i) {
              <div class="skeleton card-skeleton"></div>
            }
          </div>
        } @else if (data(); as d) {
          @if (d.featuredClubs.length > 0) {
            <div class="club-grid">
              @for (club of d.featuredClubs; track club.id) {
                <app-club-card [club]="club" />
              }
            </div>
          } @else {
            <div class="card empty">
              <p><strong>Aucun club pour le moment</strong></p>
              <p class="muted">Les premiers clubs apparaîtront ici dès leur création.</p>
            </div>
          }
        }
      </section>

      <section class="stack" aria-labelledby="events-title">
        <div class="section-head">
          <h2 id="events-title">Prochains événements</h2>
          <a routerLink="/evenements" class="more">Tout l’agenda →</a>
        </div>
        @if (loading()) {
          <div class="stack" aria-hidden="true">
            <div class="skeleton row-skeleton"></div>
            <div class="skeleton row-skeleton"></div>
          </div>
        } @else if (data(); as d) {
          @if (d.upcomingEvents.length > 0) {
            <app-event-list [events]="d.upcomingEvents" />
          } @else {
            <div class="card empty">
              <p><strong>Aucun événement à venir</strong></p>
              <p class="muted">Revenez bientôt : les clubs publient leurs événements ici.</p>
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