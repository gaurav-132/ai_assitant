import { query } from '../db/connection.js';
import qdrantService from '../services/qdrantService.js';

export class DocumentController {
    // Get all documents
    async getDocuments(req, res, next) {
        try {
            const result = await query(
                `SELECT id, title, mime_type, file_size, url, status, indexed_at, created_at, error_message
           FROM documents
           WHERE user_id = $1
           ORDER BY created_at DESC`,
                [req.user.id]
            );

            res.json({ documents: result.rows });
        } catch (error) {
            next(error);
        }
    }

    // Get document details
    async getDocument(req, res, next) {
        try {
            const result = await query(
                `SELECT d.*, COUNT(dc.id) as chunk_count
           FROM documents d
           LEFT JOIN document_chunks dc ON d.id = dc.document_id
           WHERE d.id = $1 AND d.user_id = $2
           GROUP BY d.id`,
                [req.params.id, req.user.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({ error: 'Document not found' });
            }

            res.json({ document: result.rows[0] });
        } catch (error) {
            next(error);
        }
    }

    // Delete document
    async deleteDocument(req, res, next) {
        try {
            const result = await query(
                'DELETE FROM documents WHERE id = $1 AND user_id = $2 RETURNING *',
                [req.params.id, req.user.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({ error: 'Document not found' });
            }

            // Delete from Qdrant
            await qdrantService.deleteByDocumentId(req.params.id);

            res.json({ message: 'Document deleted successfully' });
        } catch (error) {
            next(error);
        }
    }

    // Get indexing statistics
    async getStats(req, res, next) {
        try {
            const result = await query(
                `SELECT 
             COUNT(*) as total,
             COUNT(*) FILTER (WHERE status = 'indexed') as indexed,
             COUNT(*) FILTER (WHERE status = 'pending') as pending,
             COUNT(*) FILTER (WHERE status = 'failed') as failed,
             SUM(file_size) as total_size
           FROM documents
           WHERE user_id = $1`,
                [req.user.id]
            );

            res.json({ stats: result.rows[0] });
        } catch (error) {
            next(error);
        }
    }
}

export default new DocumentController();
