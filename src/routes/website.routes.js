import { Router } from 'express';
import * as websiteController from '../controllers/website.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { createWebsiteSchema } from '../validators/website.validator.js';

const router = Router();

// Website management requires JWT account owner authentication
router.use(requireAuth({ allowApiKey: false }));

router.post('/', validateRequest(createWebsiteSchema), websiteController.createWebsite);
router.get('/', websiteController.listWebsites);
router.delete('/:websiteId', websiteController.deleteWebsite);

export default router;
