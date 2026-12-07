import type { ImageType } from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ImageRepository } from '../types/domain.js';

/** Espace de stockage public créé par la migration `club_images`. */
const BUCKET = 'club-images';

export class SupabaseImageRepository implements ImageRepository {
  constructor(private readonly db: SupabaseClient) {}

  async upload(path: string, data: Buffer, type: ImageType): Promise<string> {
    const bucket = this.db.storage.from(BUCKET);
    const { error } = await bucket.upload(path, data, { contentType: type, cacheControl: '31536000' });
    if (error) throw error;
    return bucket.getPublicUrl(path).data.publicUrl;
  }

  async remove(url: string): Promise<void> {
    const bucket = this.db.storage.from(BUCKET);
    const prefix = bucket.getPublicUrl('').data.publicUrl;
    if (!url.startsWith(prefix)) return;
    const path = url.slice(prefix.length).replace(/^\/+/, '');
    const { error } = await bucket.remove([path]);
    if (error) throw error;
  }
}
