import { Router } from 'express';
import {
  registerOrSelectClient,
  searchExistingClients,
  saveWorkflowDraft,
  getWorkflowEnquiry,
  createOfferingRevision,
  sendOfferingToClient,
  finalizeAndSendToPO,
  getPOTrackingList,
  updatePOStatus,
  submitWorkflowForApproval,
  approveWorkflowAsAdmin,
  uploadPOMaterialListPdf,
  sendPOMaterialListToExecution,
  checkPOInventoryPrices,
  sendPOCurrentPriceToAdmin,
  generateAdminQuotationFromPO,
  moveSalesQuotation,
  adminForwardToPO
} from '../controllers/workflowController.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { USER_ROLES } from '../constants/roles.js';
import { upload } from '../middleware/upload.js';

const router = Router();

router.use(requireAuth);

// Client operations for Step 1
router.post('/client', requireRoles([USER_ROLES.SALES, USER_ROLES.ADMIN]), registerOrSelectClient);
router.get('/clients/search', requireRoles([USER_ROLES.SALES, USER_ROLES.ADMIN]), searchExistingClients);

// Workflow Enquiry Drafts (Steps 1 to 4)
router.post('/draft', requireRoles([USER_ROLES.SALES, USER_ROLES.ADMIN]), saveWorkflowDraft);
router.get('/enquiry/:id', requireRoles([USER_ROLES.SALES, USER_ROLES.ADMIN]), getWorkflowEnquiry);

// Step 5: Offering Management & Revisions
router.post('/offering-revision', requireRoles([USER_ROLES.SALES, USER_ROLES.ADMIN]), createOfferingRevision);
router.post('/offering-send', requireRoles([USER_ROLES.SALES, USER_ROLES.ADMIN]), sendOfferingToClient);
router.post('/submit-approval', requireRoles([USER_ROLES.SALES, USER_ROLES.ADMIN]), submitWorkflowForApproval);
router.post('/approve-admin', requireRoles([USER_ROLES.ADMIN]), approveWorkflowAsAdmin);

// Step 6: Finalize & PO Handover
router.post('/finalize-to-po', requireRoles([USER_ROLES.SALES, USER_ROLES.ADMIN]), finalizeAndSendToPO);

// PO Team Tracking (Sales, Admin & PO_TEAM)
router.get('/po-tracking', requireRoles([USER_ROLES.SALES, USER_ROLES.ADMIN, USER_ROLES.PO_TEAM]), getPOTrackingList);
router.put('/po-tracking/:id/status', requireRoles([USER_ROLES.PO_TEAM, USER_ROLES.ADMIN]), updatePOStatus);
router.post('/po-tracking/:id/upload-material-list', requireRoles([USER_ROLES.PO_TEAM, USER_ROLES.ADMIN]), upload.single('materialListPdf'), uploadPOMaterialListPdf);
router.post('/po-tracking/:id/send-material-list', requireRoles([USER_ROLES.PO_TEAM, USER_ROLES.ADMIN]), sendPOMaterialListToExecution);
router.get('/po-tracking/:id/check-inventory-prices', requireRoles([USER_ROLES.PO_TEAM, USER_ROLES.ADMIN]), checkPOInventoryPrices);
router.post('/po-tracking/:id/send-current-price', requireRoles([USER_ROLES.PO_TEAM, USER_ROLES.ADMIN]), sendPOCurrentPriceToAdmin);
router.post('/po-tracking/:id/generate-admin-quotation', requireRoles([USER_ROLES.ADMIN]), generateAdminQuotationFromPO);
router.post('/po-tracking/:id/move-quotation', requireRoles([USER_ROLES.SALES, USER_ROLES.ADMIN]), moveSalesQuotation);
router.post('/po-tracking/:id/admin-forward-to-po', requireRoles([USER_ROLES.ADMIN]), adminForwardToPO);

export default router;

