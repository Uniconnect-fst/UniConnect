import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { can } from '@uniconnect/shared';
import { AuthService } from '../../core/services/auth.service';

/** Onglets de l'espace administration ; US20 : un enseignant n'a que ceux des clubs. */
@Component({
  selector: 'app-admin-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="tabs" [attr.aria-label]="teacher() ? 'Clubs officiels' : 'Administration'">
      @if (!teacher()) {
        <a routerLink="/administration/tableau-de-bord" routerLinkActive="active">Tableau de bord</a>
      }
      <a routerLink="/administration/clubs" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Clubs</a>
      @if (!teacher()) {
        <a routerLink="/administration/comptes" routerLinkActive="active">Comptes</a>
        <a routerLink="/administration/signalements" routerLinkActive="active">Signalements</a>
      }
      <a routerLink="/administration/clubs/nouveau" routerLinkActive="active">Nouveau club</a>
    </nav>
  `,
})
export class AdminNavComponent {
  private readonly auth = inject(AuthService);
  protected readonly teacher = computed(() => can(this.auth.user(), 'nav:clubs-officiels'));
}
