import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import connectorController from '../controllers/connectorController.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

// Get all connectors for user
router.get('/', connectorController.getConnectors);

// Connect Google Drive (called after OAuth)
router.post('/google-drive', connectorController.connectGoogleDrive);

// Get connector status
router.get('/:id/status', connectorController.getConnectorStatus);

// Trigger manual sync
router.post('/:id/sync', connectorController.syncConnector);

// Disconnect connector
router.delete('/:id', connectorController.deleteConnector);

export default router;
