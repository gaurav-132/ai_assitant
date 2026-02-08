import { pipeline } from '@xenova/transformers';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('embeddingService');

class EmbeddingService {
    constructor() {
        this.model = null;
        this.modelName = 'Xenova/all-MiniLM-L6-v2';
        this.initPromise = null;
    }

    async initialize() {
        if (this.model) return;

        if (!this.initPromise) {
            this.initPromise = this._loadModel();
        }

        await this.initPromise;
    }

    async _loadModel() {
        try {
            logger.info('Loading embedding model...', { model: this.modelName });
            this.model = await pipeline('feature-extraction', this.modelName);
            logger.info('Embedding model loaded successfully');
        } catch (error) {
            logger.error('Failed to load embedding model', { error: error.message });
            throw error;
        }
    }

    async generateEmbedding(text) {
        await this.initialize();

        try {
            const output = await this.model(text, {
                pooling: 'mean',
                normalize: true
            });

            return Array.from(output.data);
        } catch (error) {
            logger.error('Failed to generate embedding', { error: error.message });
            throw error;
        }
    }

    async generateEmbeddings(texts, batchSize = 10) {
        await this.initialize();

        const embeddings = [];

        for (let i = 0; i < texts.length; i += batchSize) {
            const batch = texts.slice(i, i + batchSize);
            logger.debug('Generating embeddings batch', {
                batch: i / batchSize + 1,
                size: batch.length
            });

            for (const text of batch) {
                const embedding = await this.generateEmbedding(text);
                embeddings.push(embedding);
            }
        }

        logger.info('Generated embeddings', { count: embeddings.length });
        return embeddings;
    }
}

export default new EmbeddingService();
