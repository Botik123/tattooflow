import { Router } from 'express';
import { getSeatSlots, getSeats, getWorkspaceDay, reserveSeat } from '../controllers/workspace.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { reserveSeatSchema } from '../validation/schemas';

const router = Router();

router.get('/seats', authenticate, getSeats);
router.get('/day', authenticate, getWorkspaceDay);
router.get('/seats/:seatId/slots', authenticate, getSeatSlots);
router.post('/seats/:seatId/reserve', authenticate, validate(reserveSeatSchema), reserveSeat);

export default router;