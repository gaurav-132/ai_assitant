import Queue from 'bull';
import { query, transaction } from '../db/connection.js';
import connectorService from './connectorService.js';
import embeddingService from './embeddingService.js';
import qdrantService from './qdrantService.js';
import { createLogger } from '../utils/logger.js';
import { IndexingError } from '../utils/errors.js';
import pdfParse from 'pdf-parse';
import { v4 as uuidv4 } from 'uuid';

const logger = createLogger('indexingService');

// Create job queue
const indexingQueue = new Queue('document-indexing', {
    redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: process.env.REDIS_PORT || 6379
    }
});

// Chunking configuration
const CHUNK_CONFIG = {
    maxTokens: 512,
    overlapTokens: 50,
    minChunkSize: 100
};

class IndexingService {
    constructor() {
        this.setupQueueProcessor();
    }

    setupQueueProcessor() {
        indexingQueue.process(async (job) => {
            const { connectorId, userId, fileId } = job.data;

            try {
                await this.indexDocument(userId, connectorId, fileId);
            } catch (error) {
                logger.error('Indexing job failed', {
                    fileId,
                    error: error.message
                });
                throw error;
            }
        });

        indexingQueue.on('completed', (job) => {
            logger.info('Indexing job completed', { jobId: job.id });
        });

        indexingQueue.on('failed', (job, err) => {
            logger.error('Indexing job failed', {
                jobId: job.id,
                error: err.message
            });
        });
    }

    async queueSync(connectorId, userId) {
        try {
            const connector = await connectorService.getConnector(connectorId, userId);
            const files = await connectorService.fetchGoogleDriveFiles(
                connector,
                parseInt(process.env.MAX_DOCUMENTS_PER_USER) || 100
            );

            logger.info('Queueing files for indexing', {
                connectorId,
                fileCount: files.length
            });

            for (const file of files) {
                // Create document record
                await query(
                    `INSERT INTO documents (user_id, connector_id, external_id, title, mime_type, file_size, url, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (user_id, external_id) DO UPDATE
           SET status = 'pending', updated_at = NOW()`,
                    [
                        userId,
                        connectorId,
                        file.id,
                        file.name,
                        file.mimeType,
                        file.size || 0,
                        file.webViewLink,
                        'pending'
                    ]
                );

                // Queue for indexing
                await indexingQueue.add({
                    connectorId,
                    userId,
                    fileId: file.id
                });
            }

            // Update last sync time
            await query(
                'UPDATE connectors SET last_sync_at = NOW() WHERE id = $1',
                [connectorId]
            );

            return { queued: files.length };
        } catch (error) {
            logger.error('Failed to queue sync', { error: error.message });
            throw error;
        }
    }

    async indexDocument(userId, connectorId, externalId) {
        try {
            // Get document record
            const docResult = await query(
                'SELECT * FROM documents WHERE external_id = $1 AND user_id = $2',
                [externalId, userId]
            );

            if (docResult.rows.length === 0) {
                throw new IndexingError('Document not found');
            }

            const document = docResult.rows[0];
            logger.info('Starting document indexing', {
                documentId: document.id,
                title: document.title
            });

            // Get connector and Drive client
            const connector = await connectorService.getConnector(connectorId, userId);
            const drive = await connectorService.getGoogleDriveClient(connector);

            // Extract text based on mime type
            let text;
            if (document.mime_type === 'application/pdf') {
                text = await this.extractPdfText(drive, externalId);
            } else if (document.mime_type === 'application/vnd.google-apps.document') {
                text = await this.extractGoogleDocText(drive, externalId);
            } else {
                throw new IndexingError('Unsupported file type', document.id);
            }

            // Chunk the text
            const chunks = this.chunkText(text);
            logger.info('Text chunked', {
                documentId: document.id,
                chunkCount: chunks.length
            });

            // Generate embeddings
            const embeddings = await embeddingService.generateEmbeddings(
                chunks.map(c => c.text)
            );

            // Store in Qdrant and database
            await transaction(async (client) => {
                // Delete existing chunks
                await client.query(
                    'DELETE FROM document_chunks WHERE document_id = $1',
                    [document.id]
                );

                // Insert into Qdrant and track in database
                const points = chunks.map((chunk, idx) => {
                    const pointId = uuidv4();
                    return {
                        id: pointId,
                        vector: embeddings[idx],
                        payload: {
                            user_id: userId,
                            document_id: document.id,
                            chunk_index: idx,
                            text: chunk.text,
                            title: document.title,
                            mime_type: document.mime_type,
                            url: document.url,
                            indexed_at: Math.floor(Date.now() / 1000)
                        }
                    };
                });

                await qdrantService.upsertPoints(points);

                // Store chunk references
                for (let i = 0; i < points.length; i++) {
                    await client.query(
                        `INSERT INTO document_chunks (document_id, chunk_index, qdrant_point_id, text_preview)
             VALUES ($1, $2, $3, $4)`,
                        [
                            document.id,
                            i,
                            points[i].id,
                            chunks[i].text.substring(0, 200)
                        ]
                    );
                }

                // Mark document as indexed
                await client.query(
                    `UPDATE documents 
           SET status = 'indexed', indexed_at = NOW(), updated_at = NOW()
           WHERE id = $1`,
                    [document.id]
                );
            });

            logger.info('Document indexed successfully', {
                documentId: document.id,
                chunkCount: chunks.length
            });

            return { success: true, chunks: chunks.length };
        } catch (error) {
            logger.error('Document indexing failed', {
                externalId,
                error: error.message
            });

            // Mark document as failed
            await query(
                `UPDATE documents 
         SET status = 'failed', error_message = $1, updated_at = NOW()
         WHERE external_id = $2 AND user_id = $3`,
                [error.message, externalId, userId]
            );

            throw new IndexingError(error.message, externalId);
        }
    }

    async extractPdfText(drive, fileId) {
        const response = await drive.files.get(
            { fileId, alt: 'media' },
            { responseType: 'arraybuffer' }
        );

        const pdfData = await pdfParse(Buffer.from(response.data));
        return pdfData.text;
    }

    async extractGoogleDocText(drive, fileId) {
        const response = await drive.files.export({
            fileId,
            mimeType: 'text/plain'
        });

        return response.data;
    }

    chunkText(text) {
        // Simple sentence-based chunking
        const sentences = text.match(/[^.!?]+[.!?]+/g) || [text];
        const chunks = [];
        let currentChunk = [];
        let currentLength = 0;

        for (const sentence of sentences) {
            const sentenceLength = sentence.split(/\s+/).length;

            if (currentLength + sentenceLength > CHUNK_CONFIG.maxTokens && currentChunk.length > 0) {
                chunks.push({
                    text: currentChunk.join(' ').trim(),
                    tokenCount: currentLength
                });

                // Keep overlap
                const overlapSentences = currentChunk.slice(-2);
                currentChunk = [...overlapSentences, sentence];
                currentLength = overlapSentences.join(' ').split(/\s+/).length + sentenceLength;
            } else {
                currentChunk.push(sentence);
                currentLength += sentenceLength;
            }
        }

        // Add final chunk
        if (currentChunk.length > 0 && currentLength >= CHUNK_CONFIG.minChunkSize) {
            chunks.push({
                text: currentChunk.join(' ').trim(),
                tokenCount: currentLength
            });
        }

        return chunks;
    }
}

export default new IndexingService();
