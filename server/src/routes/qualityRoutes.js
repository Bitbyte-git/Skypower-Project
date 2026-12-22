import { Router } from 'express';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { USER_ROLES } from '../constants/roles.js';
import {
  getQualityInspections,
  updateTestCheck,
  addQualityNoteAndReassign,
  resolveQualityNote,
  releaseToNextTeam,
  updateSimpleQCStatus
} from '../controllers/qualityController.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/inspections',
  requireRoles([USER_ROLES.QUALITY_TESTING, USER_ROLES.ADMIN, USER_ROLES.MANAGER, USER_ROLES.MANUFACTURING, USER_ROLES.ACCOUNTANT]),
  getQualityInspections
);

router.put(
  '/inspections/:id/test-check',
  requireRoles([USER_ROLES.QUALITY_TESTING, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  updateTestCheck
);

router.post(
  '/inspections/:id/notes',
  requireRoles([USER_ROLES.QUALITY_TESTING, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  addQualityNoteAndReassign
);

router.put(
  '/inspections/:id/notes/:noteId/resolve',
  requireRoles([
    USER_ROLES.QUALITY_TESTING,
    USER_ROLES.ADMIN,
    USER_ROLES.MANAGER,
    USER_ROLES.MANUFACTURING,
    USER_ROLES.STOCK_ADMIN,
    USER_ROLES.ACCOUNTANT,
    USER_ROLES.DESIGN_ENGINEER,
    USER_ROLES.ENGINEERING_MANAGER
  ]),
  resolveQualityNote
);

router.post(
  '/inspections/:id/release',
  requireRoles([USER_ROLES.QUALITY_TESTING, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  releaseToNextTeam
);

router.put(
  '/inspections/:id/simple-status',
  requireRoles([USER_ROLES.QUALITY_TESTING, USER_ROLES.ADMIN, USER_ROLES.MANAGER]),
  updateSimpleQCStatus
);

export default router;
