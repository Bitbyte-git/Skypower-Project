import { Router } from 'express';
import {
  createClient,
  getClients,
  getClientById,
  updateClient
} from '../controllers/clientController.js';
import { requireAuth, requireRoles, requireSalesOrAdmin } from '../middleware/auth.js';
import { USER_ROLES } from '../constants/roles.js';
import { validate } from '../middleware/validate.js';
import { clientSchema } from '../validators/clientValidators.js';

const router = Router();

router.use(requireAuth);

router.post('/', requireSalesOrAdmin, validate(clientSchema), createClient);
router.get('/', requireRoles([USER_ROLES.SALES, USER_ROLES.ADMIN, USER_ROLES.MANAGER, USER_ROLES.ACCOUNTANT]), getClients);
router.get('/:id', requireRoles([USER_ROLES.SALES, USER_ROLES.ADMIN, USER_ROLES.MANAGER, USER_ROLES.ACCOUNTANT]), getClientById);
router.put('/:id', requireSalesOrAdmin, validate(clientSchema), updateClient);

export default router;

