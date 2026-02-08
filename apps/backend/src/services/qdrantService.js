import { QdrantClient } from '@qdrant/js-client-rest';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('qdrantService');

class QdrantService {
    constructor() {
        this.client = new QdrantClient({
            url: process.env.QDRANT_URL || 'http://localhost:6333'
        });
        this.collectionName = 'documents';
        this.vectorSize = 384; // all-MiniLM-L6-v2 dimension
    }

    async initialize() {
        try {
            // Check if collection exists
            const collections = await this.client.getCollections();
            const exists = collections.collections.some(
                c => c.name === this.collectionName
            );

            if (!exists) {
                logger.info('Creating Qdrant collection', {
                    name: this.collectionName
                });

                await this.client.createCollection(this.collectionName, {
                    vectors: {
                        size: this.vectorSize,
                        distance: 'Cosine'
                    }
                });

                // Create payload index for user_id (critical for isolation)
                await this.client.createPayloadIndex(this.collectionName, {
                    field_name: 'user_id',
                    field_schema: 'keyword'
                });

                logger.info('Qdrant collection created successfully');
            } else {
                logger.info('Qdrant collection already exists');
            }
        } catch (error) {
            logger.error('Failed to initialize Qdrant', { error: error.message });
            throw error;
        }
    }

    async upsertPoints(points) {
        try {
            await this.client.upsert(this.collectionName, {
                wait: true,
                points: points
            });

            logger.info('Upserted points to Qdrant', { count: points.length });
        } catch (error) {
            logger.error('Failed to upsert points', { error: error.message });
            throw error;
        }
    }

    async search(userId, queryVector, options = {}) {
        try {
            const {
                limit = 5,
                scoreThreshold = 0.7,
                additionalFilters = []
            } = options;

            // CRITICAL: Always filter by user_id for data isolation
            const filter = {
                must: [
                    {
                        key: 'user_id',
                        match: { value: userId }
                    },
                    ...additionalFilters
                ]
            };

            const results = await this.client.search(this.collectionName, {
                vector: queryVector,
                filter,
                limit,
                score_threshold: scoreThreshold,
                with_payload: true
            });

            logger.info('Qdrant search completed', {
                userId,
                results: results.length
            });

            return results;
        } catch (error) {
            logger.error('Qdrant search failed', { error: error.message });
            throw error;
        }
    }

    async deleteByDocumentId(documentId) {
        try {
            await this.client.delete(this.collectionName, {
                wait: true,
                filter: {
                    must: [
                        {
                            key: 'document_id',
                            match: { value: documentId }
                        }
                    ]
                }
            });

            logger.info('Deleted document from Qdrant', { documentId });
        } catch (error) {
            logger.error('Failed to delete from Qdrant', { error: error.message });
            throw error;
        }
    }

    async deleteByUserId(userId) {
        try {
            await this.client.delete(this.collectionName, {
                wait: true,
                filter: {
                    must: [
                        {
                            key: 'user_id',
                            match: { value: userId }
                        }
                    ]
                }
            });

            logger.info('Deleted user data from Qdrant', { userId });
        } catch (error) {
            logger.error('Failed to delete user data', { error: error.message });
            throw error;
        }
    }
}

export default new QdrantService();
