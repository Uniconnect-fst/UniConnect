import { createClubSchema, slugify, studentSearchSchema } from '@uniconnect/shared';
import { Router } from 'express';
import { requirePermission } from '../auth/middleware.js';
import type { Deps } from '../domain.js';
import { HttpError } from '../lib/http-error.js';

const MAX_SLUG_ATTEMPTS = 20;

export function adminRouter(deps: Deps): Router {
  const router = Router();

  // US17 : recherche d'un etudiant a designer comme responsable
  router.get('/admin/students', requirePermission('user:search'), async (req, res) => {
    const { q } = studentSearchSchema.parse(req.query);
    res.json({ students: await deps.users.searchStudents(q) });
  });

  // US17 : creation d'un club + designation du responsable
  router.post('/admin/clubs', requirePermission('club:create'), async (req, res) => {
    const input = createClubSchema.parse(req.body);

    const base = slugify(input.name);
    if (!base) throw new HttpError(400, 'Nom de club invalide', 'VALIDATION');

    const responsable = await deps.users.findById(input.responsableId);
    if (!responsable || responsable.role !== 'etudiant' || responsable.status !== 'actif') {
      throw new HttpError(422, 'Le responsable doit être un étudiant actif', 'INVALID_RESPONSABLE');
    }

    for (let attempt = 1; attempt <= MAX_SLUG_ATTEMPTS; attempt++) {
      const slug = attempt === 1 ? base : `${base}-${attempt}`;
      const result = await deps.clubs.createWithResponsable({
        name: input.name,
        slug,
        description: input.description,
        category: input.category,
        isOfficial: false,
        createdBy: req.user!.id,
        responsableId: responsable.id,
      });
      if (result !== 'slug_taken') {
        res.status(201).json({ club: result });
        return;
      }
    }
    throw new HttpError(409, "Impossible de générer une adresse unique pour ce club", 'SLUG_CONFLICT');
  });

  return router;
}