import { Router } from 'express';
import healthRoutes from '../modules/health/health.routes.js';
import systemRoutes from '../modules/system/system.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/system', systemRoutes);

export default router;
