import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.js';
import { requireRoles } from '../../middlewares/requireRole.js';
import { ROLES } from '../../constants/roles.js';
import { summaryReports } from './reports.controller.js';

const router = Router();
router.use(authenticate, requireRoles(ROLES.ADMIN, ROLES.GERENTE));

router.get('/summary', summaryReports);

export default router;
