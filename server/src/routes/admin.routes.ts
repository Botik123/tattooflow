import { Router } from 'express';
import { getWorkspaceLoad } from '../controllers/admin.controller';
import { authenticate, authorizeRole } from '../middleware/auth';

const router = Router();


router.get('/load', authenticate, authorizeRole(['ADMIN', 'MASTER']), getWorkspaceLoad);

export default router;