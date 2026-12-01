import { Router } from 'express';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { USER_ROLES } from '../constants/roles.js';
import { upload } from '../middleware/upload.js';
import {
  getStockAuditProjects,
  uploadStockAuditPdf,
  accountantStockPdfAction,
  getManufacturingJobs,
  getManufacturingJobById,
  recordPdfDownload,
  updateMaterialReceipt,
  updateWorkTracking,
  addManufacturingNote,
  resolveManufacturingNote,
  sendDrawingToStockAdmin,
  getTeamNotes,
  sendJobToQC
} from '../controllers/manufacturingController.js';

const router = Router();

router.use(requireAuth);

// Team-targeted Manufacturing Notes (visible to target team + Admin/Manager)
router.get(
  '/team-notes',
  requireRoles([
    USER_ROLES.ADMIN,
    USER_ROLES.MANAGER,
    USER_ROLES.STOCK_ADMIN,
    USER_ROLES.ACCOUNTANT,
    USER_ROLES.DESIGN_ENGINEER,
    USER_ROLES.ENGINEERING_MANAGER,
    USER_ROLES.ENGINEERING_REVIEWER,
    USER_ROLES.MANUFACTURING,
    USER_ROLES.QUALITY_TESTING
  ]),
  getTeamNotes
);

// Design Engineer -> Stock Admin Drawing PDF handoff
router.post(
  '/drawing/:workflowId/send-to-stock-admin',
  requireRoles([
    USER_ROLES.DESIGN_ENGINEER,
    USER_ROLES.ENGINEERING_MANAGER,
    USER_ROLES.ENGINEERING_REVIEWER,
    USER_ROLES.ADMIN,
    USER_ROLES.MANAGER
  ]),
  sendDrawingToStockAdmin
);

// Stock Admin & Accountant PDF Flow
router.get(
  '/stock-audit/projects',
  requireRoles([USER_ROLES.STOCK_ADMIN, USER_ROLES.ACCOUNTANT, USER_ROLES.ADMIN, USER_ROLES.MANAGER, USER_ROLES.MANUFACTURING]),
  getStockAuditProjects
);

router.post(
  '/stock-audit/:workflowId/upload',
  requireRoles([USER_ROLES.STOCK_ADMIN, USER_ROLES.ADMIN]),
  upload.single('stockAuditPdf'),
  uploadStockAuditPdf
);

router.post(
  '/stock-audit/:workflowId/accountant-action',
  requireRoles([USER_ROLES.ACCOUNTANT, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  accountantStockPdfAction
);

// Manufacturing Jobs & Work Tracking
router.get(
  '/jobs',
  requireRoles([USER_ROLES.MANUFACTURING, USER_ROLES.ADMIN, USER_ROLES.MANAGER, USER_ROLES.ACCOUNTANT, USER_ROLES.STOCK_ADMIN]),
  getManufacturingJobs
);

router.get(
  '/jobs/:id',
  requireRoles([USER_ROLES.MANUFACTURING, USER_ROLES.ADMIN, USER_ROLES.MANAGER, USER_ROLES.ACCOUNTANT, USER_ROLES.STOCK_ADMIN]),
  getManufacturingJobById
);

router.post(
  '/jobs/:id/download-pdf',
  requireRoles([USER_ROLES.MANUFACTURING, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  recordPdfDownload
);

router.put(
  '/jobs/:id/materials',
  requireRoles([USER_ROLES.MANUFACTURING, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  updateMaterialReceipt
);

router.put(
  '/jobs/:id/work-tracking',
  requireRoles([USER_ROLES.MANUFACTURING, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  updateWorkTracking
);

router.post(
  '/jobs/:id/send-to-qc',
  requireRoles([USER_ROLES.MANUFACTURING, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  sendJobToQC
);

router.post(
  '/jobs/:id/notes',
  requireRoles([
    USER_ROLES.MANUFACTURING,
    USER_ROLES.ADMIN,
    USER_ROLES.MANAGER,
    USER_ROLES.ACCOUNTANT,
    USER_ROLES.STOCK_ADMIN,
    USER_ROLES.DESIGN_ENGINEER,
    USER_ROLES.ENGINEERING_MANAGER
  ]),
  addManufacturingNote
);

router.put(
  '/jobs/:id/notes/:noteId/resolve',
  requireRoles([
    USER_ROLES.MANUFACTURING,
    USER_ROLES.ADMIN,
    USER_ROLES.MANAGER,
    USER_ROLES.ACCOUNTANT,
    USER_ROLES.STOCK_ADMIN,
    USER_ROLES.DESIGN_ENGINEER,
    USER_ROLES.ENGINEERING_MANAGER
  ]),
  resolveManufacturingNote
);

export default router;
