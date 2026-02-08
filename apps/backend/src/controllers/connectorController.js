import connectorService from '../services/connectorService.js';
import indexingService from '../services/indexingService.js';
import { ValidationError } from '../utils/errors.js';
import { query } from '../db/connection.js';

export class ConnectorController {
    // Get all connectors for user
    async getConnectors(req, res, next) {
        try {
            const connectors = await connectorService.getUserConnectors(req.user.id);
            res.json({ connectors });
        } catch (error) {
            next(error);
        }
    }

    // Connect Google Drive (called after OAuth)
    async connectGoogleDrive(req, res, next) {
        try {
            const { tokens } = req.body;

            if (!tokens || !tokens.access_token) {
                throw new ValidationError('Missing OAuth tokens');
            }

            const connector = await connectorService.createGoogleDriveConnector(
                req.user.id,
                tokens
            );

            // Trigger initial sync
            indexingService.queueSync(connector.id, req.user.id);

            res.json({
                connector: {
                    id: connector.id,
                    type: connector.type,
                    status: connector.status,
                    createdAt: connector.created_at
                },
                message: 'Google Drive connected successfully. Indexing started.'
            });
        } catch (error) {
            next(error);
        }
    }

    // Get connector status
    async getConnectorStatus(req, res, next) {
        try {
            const connector = await connectorService.getConnector(
                req.params.id,
                req.user.id
            );

            // Get document stats
            const stats = await query(
                `SELECT 
             COUNT(*) as total,
             COUNT(*) FILTER (WHERE status = 'indexed') as indexed,
             COUNT(*) FILTER (WHERE status = 'pending') as pending,
             COUNT(*) FILTER (WHERE status = 'failed') as failed
           FROM documents 
           WHERE connector_id = $1`,
                [req.params.id]
            );

            res.json({
                connector: {
                    id: connector.id,
                    type: connector.type,
                    status: connector.status,
                    lastSyncAt: connector.last_sync_at
                },
                documents: stats.rows[0]
            });
        } catch (error) {
            next(error);
        }
    }

    // Trigger manual sync
    async syncConnector(req, res, next) {
        try {
            const connector = await connectorService.getConnector(
                req.params.id,
                req.user.id
            );

            indexingService.queueSync(connector.id, req.user.id);

            res.json({
                message: 'Sync started',
                connectorId: connector.id
            });
        } catch (error) {
            next(error);
        }
    }

    // Disconnect connector
    async deleteConnector(req, res, next) {
        try {
            await connectorService.deleteConnector(req.params.id, req.user.id);
            res.json({ message: 'Connector disconnected successfully' });
        } catch (error) {
            next(error);
        }
    }
}

export default new ConnectorController();
