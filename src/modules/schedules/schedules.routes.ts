import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.js';
import { requireRoles } from '../../middlewares/requireRole.js';
import { ROLES } from '../../constants/roles.js';
import { validateBody } from '../../middlewares/validate.js';
import { businessHoursSchema, stylistScheduleSchema } from './schedules.schemas.js';
import { getBusinessHours, getStylistSchedules, upsertBusinessHours, upsertStylistSchedule } from './schedules.controller.js';

const router = Router();

router.get('/business', getBusinessHours);
router.get('/stylist/:stylistId', authenticate, getStylistSchedules);

router.use(authenticate);
router.put('/business', requireRoles(ROLES.ADMIN, ROLES.GERENTE), validateBody(businessHoursSchema), upsertBusinessHours);
router.put('/stylist', requireRoles(ROLES.ADMIN, ROLES.GERENTE, ROLES.ESTILISTA), validateBody(stylistScheduleSchema), upsertStylistSchedule);

export default router;
