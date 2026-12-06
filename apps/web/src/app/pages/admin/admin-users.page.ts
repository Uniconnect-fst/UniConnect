import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { USER_ROLES, USER_ROLE_LABELS, USER_STATUS_LABELS, type AdminUserDto, type UserRole } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/format';
import { AuthService } from '../../core/services/auth.service';
import { AdminNavComponent } from './admin-nav.component';

/** US19 : liste des comptes avec recherche, changement de rôle, suspension et réactivation. */
@Component({
  selector: 'app-admin-users-page',
  imports: [AdminNavComponent, FormsModule],
  template: `
    <section class="page wide">
      <header class="page-head">
        <p class="eyebrow">Administration</p>
        <h1>Comptes</h1>
        <p class="muted">Un compte suspendu ne peut plus se connecter. Vous ne pouvez pas modifier votre propre compte.</p>
        <app-admin-nav />
      </header>

      <div class="field narrow">
        <label for="user-search">Rechercher un compte</label>
        <input id="user-search" type="search" placeholder="Nom ou e-mail" [ngModel]="query()" (ngModelChange)="search($event)" />
      </div>

      @if (notice(); as n) {
        <p class="notice" [class.success]="n.kind === 'success'" [class.error]="n.kind === 'error'" role="status">{{ n.text }}</p>
      }

      @if (loading()) {
        <div class="stack" aria-hidden="true">
          <div class="skeleton row-skeleton"></div>
          <div class="skeleton row-skeleton"></div>
        </div>
      } @else if (error()) {
        <p class="notice error" role="alert">Impossible de charger les comptes.</p>
        <button type="button" class="btn ghost small" (click)="load(query())">Réessayer</button>
      } @else if (users().length === 0) {
        <div class="card empty"><p><strong>Aucun compte ne correspond</strong></p></div>
      } @else {
        <p class="muted result-count" role="status">{{ users().length }} {{ users().length > 1 ? 'comptes' : 'compte' }}</p>
        <ul class="admin-rows">
          @for (u of users(); track u.id) {
            <li class="admin-row" [class.is-off]="u.status === 'suspendu'">
              <span class="avatar" aria-hidden="true">{{ initials(u) }}</span>
              <div class="admin-row-main">
                <strong>{{ u.firstName }} {{ u.lastName }} @if (isSelf(u)) { <span class="muted">(vous)</span> }</strong>
                <small class="muted">{{ u.email }}</small>
              </div>
              <select
                class="role-select"
                [attr.aria-label]="'Rôle de ' + u.firstName + ' ' + u.lastName"
                [ngModel]="u.role"
                (ngModelChange)="changeRole(u, $event)"
                [disabled]="isSelf(u) || busyId() === u.id"
              >
                @for (r of roles; track r) {
                  <option [value]="r">{{ roleLabels[r] }}</option>
                }
              </select>
              <span class="badge" [class.warn]="u.status === 'suspendu'">{{ statusLabels[u.status] }}</span>
              <div class="admin-row-actions">
                @if (isSelf(u)) {
                  <span class="hint">Compte courant</span>
                } @else if (confirmId() === u.id) {
                  <span class="hint">Suspendre ce compte ?</span>
                  <button type="button" class="btn danger-solid small" [disabled]="busyId() !== null" (click)="setStatus(u, 'suspendu')">Oui, suspendre</button>
                  <button type="button" class="btn ghost small" (click)="confirmId.set(null)">Annuler</button>
                } @else if (u.status === 'actif') {
                  <button type="button" class="btn ghost small" [disabled]="busyId() !== null" (click)="confirmId.set(u.id)">Suspendre</button>
                } @else {
                  <button type="button" class="btn primary small" [disabled]="busyId() !== null" (click)="setStatus(u, 'actif')">Réactiver</button>
                }
              </div>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class AdminUsersPage {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  protected readonly roles = USER_ROLES;
  protected readonly roleLabels = USER_ROLE_LABELS;
  protected readonly statusLabels = USER_STATUS_LABELS;

  protected readonly users = signal<AdminUserDto[]>([]);
  protected readonly query = signal('');
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly busyId = signal<string | null>(null);
  protected readonly confirmId = signal<string | null>(null);
  protected readonly notice = signal<{ kind: 'success' | 'error'; text: string } | null>(null);

  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastLoad = 0;

  constructor() {
    void this.load('');
  }

  protected isSelf(u: AdminUserDto): boolean {
    return u.id === this.auth.user()?.id;
  }

  protected initials(u: AdminUserDto): string {
    return `${u.firstName[0] ?? ''}${u.lastName[0] ?? ''}`.toUpperCase() || (u.email[0] ?? '?').toUpperCase();
  }

  protected search(q: string): void {
    this.query.set(q);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load(q), 250);
  }

  async load(q: string): Promise<void> {
    const load = ++this.lastLoad;
    this.loading.set(true);
    this.error.set(false);
    try {
      const res = await firstValueFrom(
        this.http.get<{ users: AdminUserDto[] }>(`${environment.apiUrl}/admin/users`, { params: { q } }),
      );
      if (load === this.lastLoad) this.users.set(res.users);
    } catch {
      if (load === this.lastLoad) this.error.set(true);
    } finally {
      if (load === this.lastLoad) this.loading.set(false);
    }
  }

  protected changeRole(u: AdminUserDto, role: UserRole): Promise<void> {
    return role === u.role ? Promise.resolve() : this.update(u, { role }, `Le compte de ${u.firstName} ${u.lastName} est maintenant « ${USER_ROLE_LABELS[role]} ».`);
  }

  protected setStatus(u: AdminUserDto, status: 'actif' | 'suspendu'): Promise<void> {
    return this.update(
      u,
      { status },
      status === 'suspendu'
        ? `${u.firstName} ${u.lastName} est suspendu : la connexion lui est refusée.`
        : `${u.firstName} ${u.lastName} peut de nouveau se connecter.`,
    );
  }

  private async update(u: AdminUserDto, patch: { role?: UserRole; status?: 'actif' | 'suspendu' }, success: string): Promise<void> {
    if (this.busyId()) return;
    this.busyId.set(u.id);
    this.notice.set(null);
    try {
      const res = await firstValueFrom(this.http.patch<{ user: AdminUserDto }>(`${environment.apiUrl}/admin/users/${u.id}`, patch));
      this.users.update((list) => list.map((x) => (x.id === u.id ? res.user : x)));
      this.notice.set({ kind: 'success', text: success });
    } catch (e) {
      // La liste est rechargée : le sélecteur de rôle revient à la valeur réelle.
      this.notice.set({ kind: 'error', text: apiErrorMessage(e, 'Le changement n’a pas pu être enregistré.') });
      this.users.update((list) => [...list]);
      void this.load(this.query());
    } finally {
      this.busyId.set(null);
      this.confirmId.set(null);
    }
  }
}
