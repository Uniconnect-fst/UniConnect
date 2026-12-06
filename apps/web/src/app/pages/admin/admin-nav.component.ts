import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Onglets de l'espace administration. */
@Component({
  selector: 'app-admin-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="tabs" aria-label="Administration">
      <a routerLink="/administration/tableau-de-bord" routerLinkActive="active">Tableau de bord</a>
      <a routerLink="/administration/clubs" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Clubs</a>
      <a routerLink="/administration/comptes" routerLinkActive="active">Comptes</a>
      <a routerLink="/administration/signalements" routerLinkActive="active">Signalements</a>
      <a routerLink="/administration/clubs/nouveau" routerLinkActive="active">Nouveau club</a>
    </nav>
  `,
})
export class AdminNavComponent {}
