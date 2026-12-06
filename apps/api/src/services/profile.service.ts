import type { ProfileDto, ProfileInput } from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import type { Deps } from '../types/domain.js';

/** US24 : profil de l'étudiant (photo, filière, niveau, bio). */
export class ProfileService {
  constructor(private readonly deps: Pick<Deps, 'users'>) {}

  async get(userId: string): Promise<ProfileDto> {
    const profile = await this.deps.users.findProfile(userId);
    if (!profile) throw new HttpError(404, 'Profil introuvable', 'PROFILE_NOT_FOUND');
    return profile;
  }

  async update(userId: string, input: ProfileInput): Promise<ProfileDto> {
    await this.deps.users.updateProfile(userId, input);
    return this.get(userId);
  }
}
