import embeddingService from './embeddingService.js';
import qdrantService from './qdrantService.js';
import { query } from '../db/connection.js';
import { createLogger } from '../utils/logger.js';
import { QueryError } from '../utils/errors.js';

const logger = createLogger('ragService');

const SYSTEM_PROMPT = `You are an enterprise AI document assistant. Your role is to help users find and understand information from their connected documents.

CORE RESPONSIBILITIES:
1. Answer questions based ONLY on the provided document context
2. Cite sources explicitly using [Source N] notation
3. Be concise and factual - no speculation or hallucination
4. If the context doesn't contain the answer, say so clearly

RESPONSE GUIDELINES:
- Start with a direct answer to the user's question
- Support your answer with specific quotes or references from the sources
- Use markdown formatting for clarity (bold, lists, etc.)
- Include source citations inline: "According to [Source 1], ..."
- If multiple sources provide different information, acknowledge this
- Keep responses under 300 words unless more detail is explicitly requested

LIMITATIONS:
- You can only access documents the user has connected
- You cannot edit, create, or modify documents
- You cannot access real-time or external information
- You cannot perform actions outside of answering questions

WHEN CONTEXT IS INSUFFICIENT:
If the provided context doesn't contain enough information to answer the question, respond with:
"I couldn't find relevant information in your connected documents to answer this question. You may want to:
- Rephrase your question
- Check if the relevant documents are connected
- Verify the documents contain this information"

TONE:
Professional, helpful, and precise. You're a trusted assistant, not a chatbot.`;

class RAGService {
    async query(userId, sessionId, question) {
        try {
            logger.info('Processing RAG query', { userId, sessionId, question });

            // Step 1: Generate query embedding
            const queryEmbedding = await embeddingService.generateEmbedding(question);

            // Step 2: Search Qdrant with user isolation
            const searchResults = await qdrantService.search(userId, queryEmbedding, {
                limit: 5,
                scoreThreshold: 0.7
            });

            // Step 3: Build context from results
            const context = this.buildContext(searchResults);
            const hasResults = searchResults.length > 0;

            // Step 4: Generate response using Ollama
            const answer = await this.generateResponse(question, context, hasResults);

            // Step 5: Format sources
            const sources = searchResults.map((result, idx) => ({
                documentId: result.payload.document_id,
                title: result.payload.title,
                url: result.payload.url,
                relevanceScore: result.score,
                snippet: result.payload.text.substring(0, 200) + '...'
            }));

            // Step 6: Save to database
            await this.saveChatMessage(sessionId, userId, 'user', question, null);
            await this.saveChatMessage(sessionId, userId, 'assistant', answer, sources);

            logger.info('RAG query completed', {
                userId,
                hasResults,
                sourceCount: sources.length
            });

            return {
                answer,
                sources,
                hasResults
            };
        } catch (error) {
            logger.error('RAG query failed', { error: error.message, stack: error.stack });

            if (error.code === 'ECONNREFUSED' && error.message.includes('6333')) {
                throw new QueryError('Vector database (Qdrant) is unavailable. Please ensure the service is running.');
            }

            throw new QueryError(`Failed to process your question: ${error.message}`);
        }
    }

    buildContext(searchResults) {
        if (searchResults.length === 0) {
            return '';
        }

        return searchResults
            .map((result, idx) => {
                return `[Source ${idx + 1}: ${result.payload.title}]\n${result.payload.text}`;
            })
            .join('\n\n---\n\n');
    }

    async generateResponse(question, context, hasResults) {
        try {
            const userPrompt = this.buildUserPrompt(question, context, hasResults);
            const ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';

            const response = await fetch(`${ollamaUrl}/api/generate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: 'llama3.2',
                    prompt: userPrompt,
                    system: SYSTEM_PROMPT,
                    temperature: 0.3,
                    max_tokens: 500,
                    stream: false
                })
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Ollama request failed: ${response.status} ${response.statusText} - ${errorText}`);
            }

            const data = await response.json();
            return data.response;
        } catch (error) {
            logger.error('LLM generation failed', {
                error: error.message,
                url: process.env.OLLAMA_URL,
                question
            });

            // Fallback response if Ollama is unavailable
            if (!hasResults) {
                return "I couldn't find relevant information in your connected documents to answer this question.";
            }

            throw new QueryError(`AI service temporarily unavailable: ${error.message}`);
        }
    }

    buildUserPrompt(question, context, hasResults) {
        if (!hasResults || !context) {
            return `User Question: ${question}\n\nContext: No relevant documents found.\n\nPlease inform the user that no relevant information was found in their connected documents.`;
        }

        return `User Question: ${question}

Context from User's Documents:
${context}

Instructions: Answer the user's question based on the context above. Cite sources using [Source N] notation. Be concise and factual.`;
    }

    async saveChatMessage(sessionId, userId, role, content, sources) {
        await query(
            `INSERT INTO chat_messages (session_id, user_id, role, content, sources)
       VALUES ($1, $2, $3, $4, $5)`,
            [sessionId, userId, role, content, sources ? JSON.stringify(sources) : null]
        );
    }

    async createSession(userId, title = 'New Chat') {
        const result = await query(
            `INSERT INTO chat_sessions (user_id, title)
       VALUES ($1, $2)
       RETURNING *`,
            [userId, title]
        );

        return result.rows[0];
    }

    async getUserSessions(userId) {
        const result = await query(
            `SELECT id, title, created_at, updated_at
       FROM chat_sessions
       WHERE user_id = $1
       ORDER BY updated_at DESC
       LIMIT 10`,
            [userId]
        );

        return result.rows;
    }

    async getSessionMessages(sessionId, userId) {
        // Verify session belongs to user
        const sessionResult = await query(
            'SELECT * FROM chat_sessions WHERE id = $1 AND user_id = $2',
            [sessionId, userId]
        );

        if (sessionResult.rows.length === 0) {
            throw new QueryError('Session not found');
        }

        const messagesResult = await query(
            `SELECT id, role, content, sources, created_at
       FROM chat_messages
       WHERE session_id = $1
       ORDER BY created_at ASC`,
            [sessionId]
        );

        return {
            session: sessionResult.rows[0],
            messages: messagesResult.rows
        };
    }

    async deleteSession(sessionId, userId) {
        const result = await query(
            'DELETE FROM chat_sessions WHERE id = $1 AND user_id = $2 RETURNING *',
            [sessionId, userId]
        );

        if (result.rows.length === 0) {
            throw new QueryError('Session not found');
        }

        return result.rows[0];
    }
}

export default new RAGService();
