import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CLUB_CATEGORY_LABELS, type ClubCardDto } from '@uniconnect/shared';

/** Initiales d'un club pour son avatar : « Club Robotique » → « CR ». */
export function clubInitials(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const letters = words.length > 1 ? words[0]![0]! + words[1]![0]! : (words[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}

/** US03 : ligne de l'annuaire (logo, catégorie, nombre de membres), cliquable vers la page du club. */
@Component({
  selector: 'app-club-card',
  imports: [RouterLink],
  template: `
    <a class="club-card" [routerLink]="['/clubs', club().slug]" [attr.data-category]="club().category">
      <span class="club-card-head">
        <span class="club-avatar" aria-hidden="true">
          @if (club().logoUrl; as logo) {
            <img [src]="logo" alt="" />
          } @else {
            {{ initials() }}
          }
        </span>
        <span class="club-card-body">
          <strong class="club-card-name">{{ club().name }}</strong>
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
      </span>
      @if (club().description) {
        <span class="club-card-text">{{ club().description }}</span>
      }
      <span class="club-card-foot">
        <span class="club-card-meta">{{ membersLabel() }}</span>
        <span class="btn ghost small" aria-hidden="true">Voir le profil</span>
      </span>
    </a>
  `,
})
export class ClubCardComponent {
  readonly club = input.required<ClubCardDto>();
  protected readonly initials = computed(() => clubInitials(this.club().name));
  protected readonly categoryLabel = computed(() => CLUB_CATEGORY_LABELS[this.club().category]);
  protected readonly membersLabel = computed(() => {
    const n = this.club().memberCount;
    return n > 1 ? `${n} membres` : `${n} membre`;
  });
}