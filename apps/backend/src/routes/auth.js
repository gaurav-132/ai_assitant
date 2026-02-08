import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import authController from '../controllers/authController.js';

const router = express.Router();

// Initiate Google OAuth
router.get('/auth/google', authController.googleAuth());

// Google OAuth callback
router.get('/auth/google/callback',
    ...authController.googleAuthCallback()
);

// Get current user
router.get('/auth/me', requireAuth, authController.getCurrentUser);

// Logout
router.post('/auth/logout', authController.logout);

export default router;
