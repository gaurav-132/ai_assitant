import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import documentController from '../controllers/documentController.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

// Get all documents
router.get('/', documentController.getDocuments);

// Get document details
router.get('/:id', documentController.getDocument);

// Delete document
router.delete('/:id', documentController.deleteDocument);

// Get indexing statistics
router.get('/stats', documentController.getStats);

export default router;
