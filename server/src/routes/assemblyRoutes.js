import { Router } from 'express';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { USER_ROLES } from '../constants/roles.js';
import { getAssemblyJobs, updateAssemblyJob } from '../controllers/assemblyController.js';

const router = Router();

router.use(requireAuth);
router.use(
  requireRoles(
    USER_ROLES.ASSEMBLY,
    USER_ROLES.ADMIN,
    USER_ROLES.MANAGER
  )
);

router.get('/jobs', getAssemblyJobs);
router.put('/jobs/:id', updateAssemblyJob);

export default router;
