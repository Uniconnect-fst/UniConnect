import { randomUUID } from 'node:crypto';
import type { ClubDetailDto, ClubImageKind, ClubProfileInput, ImageType } from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import { detectImageType } from '../lib/image.js';
import type { Deps } from '../types/domain.js';

const EXTENSIONS: Record<ImageType, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** US15 : profil du club (description, catégorie, logo, bannière). */
export class ClubProfileService {
  constructor(private readonly deps: Pick<Deps, 'clubs' | 'directory' | 'images'>) {}

  async get(clubId: string): Promise<ClubDetailDto> {
    const club = await this.deps.directory.findClubById(clubId);
    if (!club) throw new HttpError(404, 'Club introuvable', 'NOT_FOUND');
    return club;
  }

  async update(clubId: string, input: ClubProfileInput): Promise<ClubDetailDto> {
    await this.get(clubId);
    await this.deps.clubs.updateProfile(clubId, input);
    return this.get(clubId);
  }

  /** Remplace le logo ou la bannière ; chaque image a sa propre adresse, donc visible aussitôt malgré les caches. */
  async setImage(clubId: string, kind: ClubImageKind, data: unknown): Promise<ClubDetailDto> {
    const type = Buffer.isBuffer(data) ? detectImageType(data) : null;
    if (!type) throw new HttpError(415, 'Choisissez une image JPEG, PNG ou WebP', 'UNSUPPORTED_IMAGE');
    const before = await this.get(clubId);
    const url = await this.deps.images.upload(`${clubId}/${kind}-${randomUUID()}.${EXTENSIONS[type]}`, data as Buffer, type);
    return this.replaceImage(before, kind, url);
  }

  async removeImage(clubId: string, kind: ClubImageKind): Promise<ClubDetailDto> {
    return this.replaceImage(await this.get(clubId), kind, null);
  }

  private async replaceImage(before: ClubDetailDto, kind: ClubImageKind, url: string | null): Promise<ClubDetailDto> {
    const field = kind === 'logo' ? 'logoUrl' : 'bannerUrl';
    const old = before[field];
    await this.deps.clubs.updateProfile(before.id, { [field]: url });
    // L'ancienne image n'est plus affichée : un échec ici ne doit pas faire échouer la modification.
    if (old) await this.deps.images.remove(old).catch((e: unknown) => console.error(e));
    return this.get(before.id);
  }
}
