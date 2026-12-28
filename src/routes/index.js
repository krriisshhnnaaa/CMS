import { Router } from 'express';
import authRoutes from './auth.routes.js';
import websiteRoutes from './website.routes.js';
import contentRoutes from './content.routes.js';
import { validateGuidHeader } from '../middleware/validateGuid.js';
import { sendSuccess } from '../utils/apiResponse.js';

const router = Router();

router.get('/health', (_req, res) => {
  return sendSuccess(res, 200, { status: 'ok', service: 'cms-baas' });
});

router.use(validateGuidHeader({ required: false }));

router.use('/auth', authRoutes);
router.use('/websites', websiteRoutes);
router.use('/content', contentRoutes);

export default router;
