import { Router } from 'express';

export function meRouter(): Router {
  const router = Router();
  router.get('/me', (req, res) => {
    res.json({ user: req.user });
  });
  return router;
}