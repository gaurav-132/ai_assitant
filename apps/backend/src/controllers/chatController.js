import ragService from '../services/ragService.js';
import { ValidationError } from '../utils/errors.js';

export class ChatController {
    // Get all chat sessions
    async getSessions(req, res, next) {
        try {
            const sessions = await ragService.getUserSessions(req.user.id);
            res.json({ sessions });
        } catch (error) {
            next(error);
        }
    }

    // Create new chat session
    async createSession(req, res, next) {
        try {
            const { title } = req.body;
            const session = await ragService.createSession(req.user.id, title);

            res.json({
                session: {
                    id: session.id,
                    title: session.title,
                    createdAt: session.created_at
                }
            });
        } catch (error) {
            next(error);
        }
    }

    // Get session with messages
    async getSession(req, res, next) {
        try {
            const data = await ragService.getSessionMessages(
                req.params.id,
                req.user.id
            );
            res.json(data);
        } catch (error) {
            next(error);
        }
    }

    // Delete session
    async deleteSession(req, res, next) {
        try {
            await ragService.deleteSession(req.params.id, req.user.id);
            res.json({ message: 'Session deleted successfully' });
        } catch (error) {
            next(error);
        }
    }

    // Send message (RAG query)
    async sendMessage(req, res, next) {
        try {
            const { message } = req.body;

            if (!message || message.trim().length === 0) {
                throw new ValidationError('Message cannot be empty');
            }

            const result = await ragService.query(
                req.user.id,
                req.params.id,
                message
            );

            res.json(result);
        } catch (error) {
            next(error);
        }
    }

    // Get messages for a session
    async getMessages(req, res, next) {
        try {
            const data = await ragService.getSessionMessages(
                req.params.id,
                req.user.id
            );
            res.json({ messages: data.messages });
        } catch (error) {
            next(error);
        }
    }
}

export default new ChatController();
