import { Router } from 'express';
import { createBooking, getBookings, updateDepositStatus } from '../controllers/booking.controller';
import { authenticate } from '../middleware/auth';

const router = Router();

router.post('/', authenticate, createBooking);
router.get('/', authenticate, getBookings);
router.patch('/:bookingId/deposit', authenticate, updateDepositStatus);

export default router;