import { Router } from 'express';
import {
  getSalesDashboard,
  getAdminDashboard,
  getReportsAnalytics,
  getNotifications
} from '../controllers/dashboardController.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { USER_ROLES } from '../constants/roles.js';

const router = Router();

router.use(requireAuth);

router.get('/sales', requireRoles([USER_ROLES.SALES, USER_ROLES.ADMIN, USER_ROLES.MANAGER]), getSalesDashboard);
router.get('/admin', requireRoles([USER_ROLES.ADMIN, USER_ROLES.MANAGER]), getAdminDashboard);
router.get('/reports', requireRoles([USER_ROLES.ADMIN, USER_ROLES.MANAGER]), getReportsAnalytics);
router.get('/notifications', getNotifications);

export default router;

