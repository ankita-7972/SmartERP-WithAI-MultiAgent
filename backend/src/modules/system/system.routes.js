import { Router } from 'express';
import { internalEchoController, systemOverviewController } from './system.controller.js';

const router = Router();

router.get('/overview', systemOverviewController);
router.get('/internal-echo', internalEchoController);

export default router;
