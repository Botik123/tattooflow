import { Router } from 'express';
import { getProfile, updateProfile } from '../controllers/master.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { updateProfileSchema } from '../validation/schemas';

const router = Router();

router.get('/', authenticate, getProfile);
router.put('/', authenticate, validate(updateProfileSchema), updateProfile);

export default router;