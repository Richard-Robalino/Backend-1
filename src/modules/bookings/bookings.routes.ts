import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.js';
import { requireRoles } from '../../middlewares/requireRole.js';
import { ROLES } from '../../constants/roles.js';
import { validateBody, validateQuery } from '../../middlewares/validate.js';
import { availabilityQuerySchema, cancelSchema, createBookingSchema, rescheduleSchema } from './bookings.schemas.js';
import { cancelBooking, createBooking, getAvailability, rescheduleBooking, stylistComplete, stylistConfirm } from './bookings.controller.js';

const router = Router();

router.get('/availability', validateQuery(availabilityQuerySchema), getAvailability);

router.use(authenticate);
router.post('/', requireRoles(ROLES.CLIENTE, ROLES.ADMIN, ROLES.GERENTE), validateBody(createBookingSchema), createBooking);
router.put('/:id/reschedule', validateBody(rescheduleSchema), rescheduleBooking);
router.post('/:id/cancel', validateBody(cancelSchema), cancelBooking);

router.post('/:id/confirm', requireRoles(ROLES.ESTILISTA), stylistConfirm);
router.post('/:id/complete', requireRoles(ROLES.ESTILISTA), stylistComplete);

export default router;
