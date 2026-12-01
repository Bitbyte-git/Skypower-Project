import { Router } from 'express';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { USER_ROLES } from '../constants/roles.js';
import { upload } from '../middleware/upload.js';
import {
  getDeliveryDispatches,
  updateDeliveryDispatch,
  submitPaymentProofToAdmin,
  adminPaymentAction,
  accountantClearAndDispatch
} from '../controllers/deliveryController.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/dispatches',
  requireRoles([USER_ROLES.DELIVERY, USER_ROLES.ADMIN, USER_ROLES.MANAGER, USER_ROLES.QUALITY_TESTING, USER_ROLES.ACCOUNTANT]),
  getDeliveryDispatches
);

router.post(
  '/accountant-payment-submit/:inspectionId',
  requireRoles([USER_ROLES.ACCOUNTANT, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  upload.single('screenshot'),
  submitPaymentProofToAdmin
);

router.post(
  '/admin-payment-action/:inspectionId',
  requireRoles([USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  adminPaymentAction
);

router.post(
  '/accountant-dispatch/:inspectionId',
  requireRoles([USER_ROLES.ACCOUNTANT, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  upload.single('deliveryPdf'),
  accountantClearAndDispatch
);

router.put(
  '/dispatches/:id',
  requireRoles([USER_ROLES.DELIVERY, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  updateDeliveryDispatch
);

export default router;
