import { Router } from 'express';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { USER_ROLES } from '../constants/roles.js';
import { getExecutionJobs, updateExecutionJob, verifyDrawingByExecution, sendApprovedDrawingToSales, reassignDrawingWork, sendToPOAfterDrawing, sendToAssemblyDept } from '../controllers/executionController.js';

const router = Router();

router.use(requireAuth);
router.use(
  requireRoles(
    USER_ROLES.EXECUTION,
    USER_ROLES.ADMIN,
    USER_ROLES.MANAGER
  )
);

router.get('/jobs', getExecutionJobs);
router.put('/jobs/:id', updateExecutionJob);
router.post('/jobs/:id/verify-drawing', verifyDrawingByExecution);
router.post('/jobs/:id/send-drawing-to-sales', sendApprovedDrawingToSales);
router.post('/jobs/:id/reassign-drawing', reassignDrawingWork);
router.post('/jobs/:id/send-to-po', sendToPOAfterDrawing);
router.post('/jobs/:id/send-to-assembly', sendToAssemblyDept);

export default router;
