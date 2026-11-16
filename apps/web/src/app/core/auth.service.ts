import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Clerk } from '@clerk/clerk-js';
import { frFR } from '@clerk/localizations';
import { ui } from '@clerk/ui';
import type { ApiErrorBody, CurrentUser } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

const BLOCKING_MESSAGES: Record<string, string> = {
  ACCOUNT_SUSPENDED: 'Votre compte est suspendu. Contactez l\u2019administration.',
  EMAIL_NOT_VERIFIED: 'Veuillez verifier votre adresse e-mail avant de vous connecter.',
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  readonly clerk = new Clerk(environment.clerkPublishableKey);

  readonly user = signal<CurrentUser | null>(null);
  readonly ready = signal(false);
  /** Motif d'un refus a la connexion (compte suspendu, e-mail non verifie). */
  readonly blockedReason = signal<string | null>(null);
  readonly isAuthenticated = computed(() => this.user() !== null);

  async init(): Promise<void> {
    await this.clerk.load({
      ui,
      localization: frFR,
      signInUrl: '/connexion',
      signUpUrl: '/inscription',
    });
    this.clerk.addListener(() => void this.refresh());
    await this.refresh();
    this.ready.set(true);
  }

  async getToken(): Promise<string | null> {
    return (await this.clerk.session?.getToken()) ?? null;
  }

  async signOut(): Promise<void> {
    await this.clerk.signOut();
    this.user.set(null);
  }

  /** Charge le profil local ; un compte refuse (suspendu...) est deconnecte immediatement. */
  async refresh(): Promise<void> {
    if (!this.clerk.session) {
      this.user.set(null);
      return;
    }
    try {
      const { user } = await firstValueFrom(this.http.get<{ user: CurrentUser }>(`${environment.apiUrl}/me`));
      this.blockedReason.set(null);
      this.user.set(user);
    } catch (e) {
      const code = (e as { error?: ApiErrorBody }).error?.error?.code ?? '';
      const reason = BLOCKING_MESSAGES[code];
      if (reason) {
        this.blockedReason.set(reason);
        await this.signOut();
      } else {
        this.user.set(null);
      }
    }
  }
}