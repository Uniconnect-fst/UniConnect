import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { can, type Action } from '@uniconnect/shared';
import { AuthService } from '../../core/services/auth.service';

/** Provisoire : la page d'accueil complète (US06) est portée par Abidi. */
@Component({
  selector: 'app-home-page',
  imports: [RouterLink],
  template: `
    <section class="hero">
      <p class="eyebrow">La vie associative du campus</p>
      @if (auth.user(); as user) {
        <h1>Bonjour {{ user.firstName || 'et bienvenue' }}</h1>
      } @else {
        <h1>Votre campus. Vos clubs. Votre communauté.</h1>
      }
      <p class="lead">Découvrez les clubs, rejoignez-les et inscrivez-vous à leurs événements, au même endroit.</p>

      <div class="actions">
        <a routerLink="/evenements" class="btn ghost">Voir l’agenda</a>
        @if (!auth.isAuthenticated()) {
          <a routerLink="/inscription" class="btn primary">Créer un compte</a>
          <a routerLink="/connexion" class="btn ghost">Se connecter</a>
        }
        @if (allowed('nav:administration')) {
          <a routerLink="/administration/clubs/nouveau" class="btn primary">Créer un club</a>
        }
        @if (allowed('nav:gerer-club')) {
          <a routerLink="/gerer-mon-club" class="btn primary">Gérer mon club</a>
        }
        @if (allowed('nav:mon-espace')) {
          <a routerLink="/mon-espace" class="btn ghost">Mon espace</a>
        }
      </div>
    </section>
  `,
})
export class HomePage {
  protected readonly auth = inject(AuthService);
  protected allowed = (action: Action): boolean => can(this.auth.user(), action);
}