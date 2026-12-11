import { Router } from 'express';
import { createBooking, getBookings } from '../controllers/booking.controller';
import { authenticate } from '../middleware/auth';

const router = Router();

router.post('/', authenticate, createBooking);
router.get('/', authenticate, getBookings);

export default router;