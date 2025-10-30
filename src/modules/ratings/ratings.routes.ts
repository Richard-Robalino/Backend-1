import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { createRatingSchema } from './ratings.schemas.js';
import { createRating } from './ratings.controller.js';
import { requireRoles } from '../../middlewares/requireRole.js';
import { ROLES } from '../../constants/roles.js';

const router = Router();

router.use(authenticate);
router.post('/', requireRoles(ROLES.CLIENTE), validateBody(createRatingSchema), createRating);

export default router;
