import { Router } from 'express';
import {
  createQuotation,
  reviseQuotation,
  getQuotations,
  getQuotationById,
  updateQuotationStatus
} from '../controllers/quotationController.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { USER_ROLES } from '../constants/roles.js';
import { validate } from '../middleware/validate.js';
import {
  createQuotationSchema,
  reviseQuotationSchema
} from '../validators/quotationValidators.js';

const router = Router();

router.use(requireAuth);

router.get('/', getQuotations);
router.get('/:id', getQuotationById);

// Sales, Manager & Admin quotation generation & revisions
router.post('/', requireRoles([USER_ROLES.ADMIN, USER_ROLES.MANAGER, USER_ROLES.SALES]), validate(createQuotationSchema), createQuotation);
router.post('/:id/revise', requireRoles([USER_ROLES.ADMIN, USER_ROLES.MANAGER, USER_ROLES.SALES]), validate(reviseQuotationSchema), reviseQuotation);
router.patch('/:id/status', requireRoles([USER_ROLES.ADMIN, USER_ROLES.MANAGER, USER_ROLES.SALES]), updateQuotationStatus);

export default router;

