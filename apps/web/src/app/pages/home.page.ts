import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';

/** Provisoire : la page d'accueil (US06) est portee par Abidi. */
@Component({
  selector: 'app-home-page',
  imports: [RouterLink],
  template: `
    <h2>Bienvenue{{ auth.user() ? ', ' + auth.user()!.firstName : '' }}</h2>
    <p>Decouvrez les clubs du campus et leurs evenements.</p>
    @if (!auth.isAuthenticated()) {
      <a routerLink="/inscription">Creer un compte</a>
    }
  `,
})
export class HomePage {
  protected readonly auth = inject(AuthService);
}