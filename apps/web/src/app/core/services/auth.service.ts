import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Clerk } from '@clerk/clerk-js';
import { frFR } from '@clerk/localizations';
import { ui } from '@clerk/ui';
import type { ApiErrorBody, CurrentUser } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

const BLOCKING_MESSAGES: Record<string, string> = {
  ACCOUNT_SUSPENDED: 'Votre compte est suspendu. Contactez l’administration.',
  EMAIL_NOT_VERIFIED: 'Veuillez vérifier votre adresse e-mail avant de vous connecter.',
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  readonly clerk = new Clerk(environment.clerkPublishableKey);

  readonly user = signal<CurrentUser | null>(null);
  readonly ready = signal(false);
  /** Motif d'un refus à la connexion (compte suspendu, e-mail non vérifié). */
  readonly blockedReason = signal<string | null>(null);
  /** Session Clerk valide mais API injoignable. */
  readonly serviceDown = signal(false);
  readonly isAuthenticated = computed(() => this.user() !== null);

  async init(): Promise<void> {
    await this.clerk.load({
      ui,
      localization: frFR,
      signInUrl: '/connexion',
      signUpUrl: '/inscription',
      appearance: {
        variables: {
          colorPrimary: '#0b2a6f',
          borderRadius: '0.25rem',
          fontFamily: "'Instrument Sans', 'Segoe UI', system-ui, sans-serif",
        },
      },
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

  /** US24 : remplace la photo du compte (hébergée par Clerk) et renvoie son adresse ; null la supprime. */
  async setPhoto(file: File | null): Promise<string | null> {
    const account = this.clerk.user;
    if (!account) throw new Error('Session expirée');
    await account.setProfileImage({ file });
    await account.reload();
    return file ? (this.clerk.user?.imageUrl ?? null) : null;
  }

  /** Charge le profil local ; un compte refusé (suspendu…) est déconnecté immédiatement. */
  async refresh(): Promise<void> {
    if (!this.clerk.session) {
      this.user.set(null);
      this.serviceDown.set(false);
      return;
    }
    try {
      const { user } = await firstValueFrom(this.http.get<{ user: CurrentUser }>(`${environment.apiUrl}/me`));
      this.blockedReason.set(null);
      this.serviceDown.set(false);
      this.user.set(user);
    } catch (e) {
      const code = (e as { error?: ApiErrorBody }).error?.error?.code ?? '';
      const reason = BLOCKING_MESSAGES[code];
      this.user.set(null);
      if (reason) {
        this.blockedReason.set(reason);
        await this.signOut();
        await this.router.navigateByUrl('/connexion');
      } else {
        this.serviceDown.set(true);
      }
    }
  }
}