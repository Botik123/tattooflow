import { Router } from 'express';
import {
  cancelBooking,
  createBooking,
  getBookings,
  updateBooking,
  updateBookingStatus,
  updateDepositStatus,
} from '../controllers/booking.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  createBookingSchema,
  updateBookingSchema,
  updateDepositSchema,
  updateStatusSchema,
} from '../validation/schemas';

const router = Router();

router.get('/', authenticate, getBookings);
router.post('/', authenticate, validate(createBookingSchema), createBooking);
router.patch('/:bookingId', authenticate, validate(updateBookingSchema), updateBooking);
router.patch('/:bookingId/status', authenticate, validate(updateStatusSchema), updateBookingStatus);
router.delete('/:bookingId', authenticate, cancelBooking);
router.patch('/:bookingId/deposit', authenticate, validate(updateDepositSchema), updateDepositStatus);

export default router;