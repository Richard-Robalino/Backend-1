import { Router } from 'express';
import { listStylists } from './stylists.controller.js';

const router = Router();
router.get('/', listStylists);

export default router;
