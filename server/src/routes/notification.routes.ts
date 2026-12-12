import { Router } from 'express';
import { getUpcomingNotifications } from '../controllers/notification.controller';
import { authenticate } from '../middleware/auth';

const router = Router();

router.get('/', authenticate, getUpcomingNotifications);

export default router;