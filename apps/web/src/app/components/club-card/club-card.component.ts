import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CLUB_CATEGORY_LABELS, can, type ClubCardDto } from '@uniconnect/shared';
import { AuthService } from '../../core/services/auth.service';

/** Initiales d'un club pour son avatar : « Club Robotique » → « CR ». */
export function clubInitials(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const letters = words.length > 1 ? words[0]![0]! + words[1]![0]! : (words[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}

/**
 * US03 : carte d'un club de l'annuaire (logo, catégorie, description, nombre de membres).
 * US07 : « Rejoindre » directement depuis la carte ; l'état de la demande s'y affiche.
 */
@Component({
  selector: 'app-club-card',
  imports: [RouterLink],
  template: `
    <article class="club-card" [attr.data-category]="club().category">
      <div class="club-card-head">
        <span class="club-avatar" aria-hidden="true">
          @if (club().logoUrl; as logo) {
            <img [src]="logo" alt="" />
          } @else {
            {{ initials() }}
          }
        </span>
        <span class="club-card-body">
          <a class="club-card-name" [routerLink]="['/clubs', club().slug]">{{ club().name }}</a>
          <span class="club-card-tags">
            <span class="chip category">{{ categoryLabel() }}</span>
            @if (club().isOfficial) {
              <span class="chip official">Officiel</span>
            }
            @if (!club().isActive) {
              <span class="badge warn">Désactivé</span>
            }
          </span>
        </span>
      </div>
      @if (club().description) {
        <p class="club-card-text">{{ club().description }}</p>
      }
      <div class="club-card-foot">
        <span class="club-card-meta">{{ membersLabel() }}</span>
        <span class="club-card-actions">
          <a class="btn ghost small" [routerLink]="['/clubs', club().slug]">Voir le profil</a>
          @switch (joinState()) {
            @case ('visitor') {
              <a class="btn primary small" routerLink="/connexion">Rejoindre</a>
            }
            @case ('can') {
              <button type="button" class="btn primary small" [disabled]="busy()" (click)="join.emit(club())">
                {{ busy() ? 'Envoi…' : 'Rejoindre' }}
              </button>
            }
            @case ('pending') {
              <span class="btn sent small" role="status">✓ Envoyée</span>
            }
            @case ('member') {
              <span class="btn sent small" role="status">✓ Membre</span>
            }
          }
        </span>
      </div>
    </article>
  `,
})
export class ClubCardComponent {
  private readonly auth = inject(AuthService);

  readonly club = input.required<ClubCardDto>();
  /** Une demande d'adhésion est en cours d'envoi pour ce club. */
  readonly busy = input(false);
  /** Demande de l'étudiant connecté : le parent envoie la requête. */
  readonly join = output<ClubCardDto>();

  protected readonly initials = computed(() => clubInitials(this.club().name));
  protected readonly categoryLabel = computed(() => CLUB_CATEGORY_LABELS[this.club().category]);
  protected readonly membersLabel = computed(() => {
    const n = this.club().memberCount;
    return n > 1 ? `${n} membres` : `${n} membre`;
  });
  protected readonly joinState = computed<'visitor' | 'can' | 'pending' | 'member' | 'none'>(() => {
    if (!this.auth.isAuthenticated()) return 'visitor';
    if (!can(this.auth.user(), 'membership:request')) return 'none';
    const status = this.club().membershipStatus;
    if (status === 'accepte') return 'member';
    if (status === 'en_attente') return 'pending';
    return 'can';
  });
}
