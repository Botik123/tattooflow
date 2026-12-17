import { Router } from 'express';
import { getStudio, getStudioSchedule, updateStudio } from '../controllers/studio.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { updateStudioSchema } from '../validation/schemas';

const router = Router();

/** Рабочий процесс студии мастера (ТЗ, F-02 / F-21). */
router.use(authenticate);

router.get('/', getStudio);
router.put('/', validate(updateStudioSchema), updateStudio);
router.get('/schedule', getStudioSchedule);

export default router;