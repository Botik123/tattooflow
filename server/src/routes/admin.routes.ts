import { Router } from 'express';
import {
  cancelReservation,
  createSeat,
  deleteSeat,
  getMastersSchedule,
  getMySeats,
  getWorkspaceDay,
} from '../controllers/admin.controller';
import { authenticate, authorizeRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createSeatSchema } from '../validation/schemas';

const router = Router();

/**
 * Раздел администратора коворкинга (ТЗ, F-12 / F-14 / F-15).
 * Доступ только у роли ADMIN: каждый админ управляет своим коворкингом.
 */
router.use(authenticate, authorizeRole(['ADMIN']));

router.get('/seats', getMySeats);
router.post('/seats', validate(createSeatSchema), createSeat);
router.delete('/seats/:seatId', deleteSeat);

router.get('/day', getWorkspaceDay);
router.get('/masters-schedule', getMastersSchedule);

router.delete('/reservations/:reservationId', cancelReservation);

export default router;