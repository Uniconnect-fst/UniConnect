import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import type { NotificationDto } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

const REFRESH_MS = 60_000;
const storageKey = (userId: string) => `uniconnect:notifications-vues:${userId}`;

/**
 * US25 : notifications de l'utilisateur connecté et compteur de non lues.
 * Une notification est « non lue » si elle est plus récente que la dernière consultation de la page
 * (date gardée dans ce navigateur : le compteur n'est pas partagé entre appareils).
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  readonly items = signal<NotificationDto[]>([]);
  readonly loaded = signal(false);
  readonly error = signal(false);
  private readonly seenAt = signal(0);
  /** Date de dernière consultation (ms), pour surligner ce qui était nouveau à l'ouverture de la page. */
  readonly lastSeen = this.seenAt.asReadonly();
  readonly unread = computed(() => this.items().filter((n) => Date.parse(n.createdAt) > this.seenAt()).length);

  constructor() {
    effect((onCleanup) => {
      const user = this.auth.user();
      untracked(() => {
        this.items.set([]);
        this.loaded.set(false);
        this.seenAt.set(user ? this.readSeen(user.id) : 0);
      });
      if (!user) return;
      void this.load();
      const timer = setInterval(() => void this.load(), REFRESH_MS);
      onCleanup(() => clearInterval(timer));
    });
  }

  async load(): Promise<void> {
    if (!this.auth.user()) return;
    try {
      const res = await firstValueFrom(
        this.http.get<{ notifications: NotificationDto[] }>(`${environment.apiUrl}/me/notifications`),
      );
      this.items.set(res.notifications);
      this.error.set(false);
    } catch {
      this.error.set(true);
    } finally {
      this.loaded.set(true);
    }
  }

  markAllRead(): void {
    const user = this.auth.user();
    if (!user) return;
    const now = Date.now();
    this.seenAt.set(now);
    try {
      localStorage.setItem(storageKey(user.id), String(now));
    } catch {
      /* stockage indisponible (navigation privée) : le compteur reste valable pour cette session */
    }
  }

  private readSeen(userId: string): number {
    try {
      return Number(localStorage.getItem(storageKey(userId))) || 0;
    } catch {
      return 0;
    }
  }
}
