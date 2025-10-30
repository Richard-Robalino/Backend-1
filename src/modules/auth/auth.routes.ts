import { Router } from 'express';
import { validateBody } from '../../middlewares/validate.js';
import { authLimiter } from '../../middlewares/rateLimiter.js';
import { registerClientSchema, loginSchema, refreshSchema, googleSignInSchema, forgotPasswordSchema, resetPasswordSchema } from './auth.schemas.js';
import { registerClient, login, refresh, logout, googleSignIn, forgotPassword, resetPassword } from './auth.controller.js';
import { authenticate } from '../../middlewares/auth.js';

const router = Router();
router.use(authLimiter);

router.post('/register', validateBody(registerClientSchema), registerClient);
router.post('/login', validateBody(loginSchema), login);
router.post('/refresh', validateBody(refreshSchema), refresh);
router.post('/logout', authenticate, logout);
router.post('/google', validateBody(googleSignInSchema), googleSignIn);

router.post('/forgot-password', validateBody(forgotPasswordSchema), forgotPassword);
router.post('/reset-password', validateBody(resetPasswordSchema), resetPassword);

export default router;
