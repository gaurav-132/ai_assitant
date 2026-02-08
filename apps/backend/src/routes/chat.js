import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import chatController from '../controllers/chatController.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

// Get all chat sessions
router.get('/sessions', chatController.getSessions);

// Create new chat session
router.post('/sessions', chatController.createSession);

// Get session with messages
router.get('/sessions/:id', chatController.getSession);

// Delete session
router.delete('/sessions/:id', chatController.deleteSession);

// Send message (RAG query)
router.post('/sessions/:id/messages', chatController.sendMessage);

// Get messages for a session
router.get('/sessions/:id/messages', chatController.getMessages);

export default router;
