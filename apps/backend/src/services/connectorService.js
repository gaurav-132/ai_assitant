import { google } from 'googleapis';
import { query } from '../db/connection.js';
import { ConnectorError } from '../utils/errors.js';
import { createLogger } from '../utils/logger.js';
import crypto from 'crypto';

const logger = createLogger('connectorService');

// Encryption helpers
function encrypt(text) {
    const algorithm = 'aes-256-gcm';
    const key = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(algorithm, key, iv);

    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();

    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

function decrypt(encryptedText) {
    const algorithm = 'aes-256-gcm';
    const key = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
    const parts = encryptedText.split(':');
    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encrypted = parts[2];

    const decipher = crypto.createDecipheriv(algorithm, key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
}

export class ConnectorService {
    async createGoogleDriveConnector(userId, tokens) {
        try {
            const { access_token, refresh_token, expiry_date } = tokens;

            // Encrypt tokens
            const encryptedAccessToken = encrypt(access_token);
            const encryptedRefreshToken = refresh_token ? encrypt(refresh_token) : null;

            const result = await query(
                `INSERT INTO connectors (user_id, type, status, access_token, refresh_token, token_expiry)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (user_id, type) 
         DO UPDATE SET 
           access_token = $4,
           refresh_token = $5,
           token_expiry = $6,
           status = $3,
           updated_at = NOW()
         RETURNING *`,
                [
                    userId,
                    'google_drive',
                    'active',
                    encryptedAccessToken,
                    encryptedRefreshToken,
                    new Date(expiry_date)
                ]
            );

            logger.info('Google Drive connector created/updated', { userId });
            return result.rows[0];
        } catch (error) {
            logger.error('Failed to create connector', { error: error.message });
            throw new ConnectorError('Failed to connect Google Drive');
        }
    }

    async getConnector(connectorId, userId) {
        const result = await query(
            'SELECT * FROM connectors WHERE id = $1 AND user_id = $2',
            [connectorId, userId]
        );

        if (result.rows.length === 0) {
            throw new ConnectorError('Connector not found');
        }

        return result.rows[0];
    }

    async getUserConnectors(userId) {
        const result = await query(
            'SELECT id, type, status, last_sync_at, created_at, updated_at FROM connectors WHERE user_id = $1',
            [userId]
        );

        return result.rows;
    }

    async deleteConnector(connectorId, userId) {
        const result = await query(
            'DELETE FROM connectors WHERE id = $1 AND user_id = $2 RETURNING *',
            [connectorId, userId]
        );

        if (result.rows.length === 0) {
            throw new ConnectorError('Connector not found');
        }

        logger.info('Connector deleted', { connectorId, userId });
        return result.rows[0];
    }

    async getGoogleDriveClient(connector) {
        try {
            const oauth2Client = new google.auth.OAuth2(
                process.env.GOOGLE_CLIENT_ID,
                process.env.GOOGLE_CLIENT_SECRET,
                process.env.GOOGLE_CALLBACK_URL
            );

            // Decrypt tokens
            const accessToken = decrypt(connector.access_token);
            const refreshToken = connector.refresh_token ? decrypt(connector.refresh_token) : null;

            oauth2Client.setCredentials({
                access_token: accessToken,
                refresh_token: refreshToken,
                expiry_date: new Date(connector.token_expiry).getTime()
            });

            // Refresh token if expired
            if (new Date() >= new Date(connector.token_expiry)) {
                logger.info('Refreshing expired token', { connectorId: connector.id });
                const { credentials } = await oauth2Client.refreshAccessToken();

                // Update tokens in database
                await query(
                    `UPDATE connectors 
           SET access_token = $1, token_expiry = $2, updated_at = NOW()
           WHERE id = $3`,
                    [
                        encrypt(credentials.access_token),
                        new Date(credentials.expiry_date),
                        connector.id
                    ]
                );

                oauth2Client.setCredentials(credentials);
            }

            return google.drive({ version: 'v3', auth: oauth2Client });
        } catch (error) {
            logger.error('Failed to create Google Drive client', { error: error.message });
            throw new ConnectorError('Failed to authenticate with Google Drive', {
                action: 'reconnect_required'
            });
        }
    }

    async fetchGoogleDriveFiles(connector, maxFiles = 100) {
        try {
            const drive = await this.getGoogleDriveClient(connector);

            const response = await drive.files.list({
                pageSize: maxFiles,
                fields: 'files(id, name, mimeType, size, webViewLink, modifiedTime)',
                q: "mimeType='application/pdf' or mimeType='application/vnd.google-apps.document'"
            });

            logger.info('Fetched Google Drive files', {
                connectorId: connector.id,
                count: response.data.files.length
            });

            return response.data.files;
        } catch (error) {
            logger.error('Failed to fetch Google Drive files', { error: error.message });
            throw new ConnectorError('Failed to fetch files from Google Drive');
        }
    }
}

export default new ConnectorService();
