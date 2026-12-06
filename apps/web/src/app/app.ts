import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { USER_ROLE_LABELS, can, type Action } from '@uniconnect/shared';
import { AuthService } from './core/services/auth.service';
import { NotificationService } from './core/services/notification.service';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);

  /** US02 : liens affichés selon le rôle (même règle `can()` que l'API). */
  protected allowed = (action: Action): boolean => can(this.auth.user(), action);

  protected readonly displayName = computed(() => {
    const u = this.auth.user();
    return u ? `${u.firstName} ${u.lastName}`.trim() || u.email : '';
  });

  protected readonly userInitials = computed(() => {
    const u = this.auth.user();
    if (!u) return '';
    const letters = `${u.firstName[0] ?? ''}${u.lastName[0] ?? ''}` || (u.email[0] ?? '');
    return letters.toUpperCase();
  });

  protected readonly roleLabel = computed(() => {
    const u = this.auth.user();
    if (!u) return '';
    return u.role === 'etudiant' && u.managedClubIds.length > 0 ? 'Responsable de club' : USER_ROLE_LABELS[u.role];
  });

  protected async logout(): Promise<void> {
    await this.auth.signOut();
    await this.router.navigateByUrl('/');
  }
}