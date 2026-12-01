import { Router } from 'express';
import {
  createEnquiry,
  getEnquiries,
  getEnquiryById,
  updateEnquiry,
  submitForApproval,
  uploadEnquiryDocument,
  deleteEnquiryDocument,
  handoverToRD
} from '../controllers/enquiryController.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { USER_ROLES } from '../constants/roles.js';
import { validate } from '../middleware/validate.js';
import { upload } from '../middleware/upload.js';
import { enquirySchema } from '../validators/enquiryValidators.js';

const router = Router();

router.use(requireAuth);
router.use(requireRoles([USER_ROLES.SALES, USER_ROLES.ADMIN, USER_ROLES.MANAGER, USER_ROLES.ACCOUNTANT]));

router.post('/', validate(enquirySchema), createEnquiry);
router.get('/', getEnquiries);
router.get('/:id', getEnquiryById);
router.put('/:id', validate(enquirySchema), updateEnquiry);
router.post('/:id/submit', submitForApproval);
router.post('/:id/upload', upload.single('file'), uploadEnquiryDocument);
router.delete('/:id/documents/:docId', deleteEnquiryDocument);
router.post('/:id/handover', handoverToRD);

export default router;

