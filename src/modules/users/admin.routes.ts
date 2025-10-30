import { Router } from 'express';
import { requireRoles } from '../../middlewares/requireRole.js';
import { ROLES } from '../../constants/roles.js';
import { authenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { createUser, deleteUser, getUser, listUsers, updateOwnProfile, updateUser, getOwnProfile } from './admin.controller.js';
import { createUserSchema, updateUserSchema, updateProfileSchema } from './user.schemas.js';

const router = Router();

router.use(authenticate);

router.get('/me', getOwnProfile);
router.put('/me', validateBody(updateProfileSchema), updateOwnProfile);

// Admin only
router.post('/', requireRoles(ROLES.ADMIN), validateBody(createUserSchema), createUser);
router.get('/', requireRoles(ROLES.ADMIN), listUsers);
router.get('/:id', requireRoles(ROLES.ADMIN), getUser);
router.put('/:id', requireRoles(ROLES.ADMIN, ROLES.GERENTE), validateBody(updateUserSchema), updateUser);
router.delete('/:id', requireRoles(ROLES.ADMIN), deleteUser);

export default router;
