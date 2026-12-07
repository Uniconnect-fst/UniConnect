import { canSuperviseClub, slugify, type ClubCardDto, type ClubDto, type CreateClubInput, type CurrentUser } from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import type { Deps } from '../types/domain.js';

const MAX_SLUG_ATTEMPTS = 20;

export class ClubService {
  constructor(private readonly deps: Pick<Deps, 'clubs' | 'users' | 'directory'>) {}

  /** US17 : crée le club (URL unique, suffixée si besoin) et désigne son responsable. US20 : officiel s'il est créé par un enseignant. */
  async create(input: CreateClubInput, creator: CurrentUser): Promise<ClubDto> {
    const base = slugify(input.name);
    if (!base) throw new HttpError(400, 'Nom de club invalide', 'VALIDATION');

    const responsable = await this.deps.users.findById(input.responsableId);
    if (!responsable || responsable.role !== 'etudiant' || responsable.status !== 'actif') {
      throw new HttpError(422, 'Le responsable doit être un étudiant actif', 'INVALID_RESPONSABLE');
    }

    for (let attempt = 1; attempt <= MAX_SLUG_ATTEMPTS; attempt++) {
      const slug = attempt === 1 ? base : `${base}-${attempt}`;
      const result = await this.deps.clubs.createWithResponsable({
        name: input.name,
        slug,
        description: input.description,
        category: input.category,
        isOfficial: creator.role === 'enseignant',
        createdBy: creator.id,
        responsableId: responsable.id,
      });
      if (result !== 'slug_taken') return result;
    }
    throw new HttpError(409, 'Impossible de générer une adresse unique pour ce club', 'SLUG_CONFLICT');
  }

  /** US18 : désactive ou réactive un club ; rien n'est supprimé, la réactivation retrouve toutes les données. */
  async setActive(clubId: string, isActive: boolean, actor: CurrentUser): Promise<ClubDto> {
    const [target] = await this.deps.clubs.findByIds([clubId]);
    if (target && !canSuperviseClub(actor, target)) {
      throw new HttpError(403, 'Un enseignant ne gère que les clubs officiels', 'FORBIDDEN');
    }
    const club = await this.deps.clubs.setActive(clubId, isActive);
    if (!club) throw new HttpError(404, 'Club introuvable', 'NOT_FOUND');
    return club;
  }

  /** US18 + US20 : clubs que l'utilisateur peut désactiver ou réactiver, désactivés compris. */
  async listSupervisedBy(user: CurrentUser): Promise<ClubCardDto[]> {
    const clubs = await this.deps.directory.listClubs({ includeInactive: true });
    return clubs.filter((club) => canSuperviseClub(user, club));
  }

  /** Clubs gérés par l'utilisateur (sélecteur de « Gérer mon club »). */
  listManagedBy(user: CurrentUser): Promise<ClubDto[]> {
    return this.deps.clubs.findByIds(user.managedClubIds);
  }
}
