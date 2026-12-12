import { Router } from 'express';
import { getClientById, getClients } from '../controllers/client.controller';
import { authenticate } from '../middleware/auth';

const router = Router();

router.get('/', authenticate, getClients);
router.get('/:clientId', authenticate, getClientById);

export default router;