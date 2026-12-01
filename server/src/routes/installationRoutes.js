import { Router } from 'express';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { USER_ROLES } from '../constants/roles.js';
import { upload } from '../middleware/upload.js';
import {
  getInstallationJobs,
  updateInstallationJob,
  uploadSitePhoto,
  getAfterSalesServices,
  updateAfterSalesService,
  addServiceTicket,
  resolveServiceTicket,
  addSupportLog
} from '../controllers/installationController.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/jobs',
  requireRoles([USER_ROLES.INSTALLATION, USER_ROLES.ADMIN, USER_ROLES.MANAGER, USER_ROLES.DELIVERY]),
  getInstallationJobs
);

router.put(
  '/jobs/:id',
  requireRoles([USER_ROLES.INSTALLATION, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  updateInstallationJob
);

router.post(
  '/jobs/:id/photos',
  requireRoles([USER_ROLES.INSTALLATION, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  upload.single('photo'),
  uploadSitePhoto
);

// Separate After-Sales Service & Support (1+ Yr Warranty / AMC / Tickets)
router.get(
  '/after-sales',
  requireRoles([USER_ROLES.INSTALLATION, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  getAfterSalesServices
);

router.put(
  '/after-sales/:id',
  requireRoles([USER_ROLES.INSTALLATION, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  updateAfterSalesService
);

router.post(
  '/after-sales/:id/tickets',
  requireRoles([USER_ROLES.INSTALLATION, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  addServiceTicket
);

router.put(
  '/after-sales/:id/tickets/:ticketId/resolve',
  requireRoles([USER_ROLES.INSTALLATION, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  resolveServiceTicket
);

router.post(
  '/after-sales/:id/logs',
  requireRoles([USER_ROLES.INSTALLATION, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  addSupportLog
);

export default router;
