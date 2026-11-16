import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Onglets de l'espace administration. */
@Component({
  selector: 'app-admin-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="tabs" aria-label="Administration">
      <a routerLink="/administration/clubs/nouveau" routerLinkActive="active">Créer un club</a>
      <a routerLink="/administration/signalements" routerLinkActive="active">Signalements</a>
    </nav>
  `,
})
export class AdminNavComponent {}
