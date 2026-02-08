import { createLogger } from '../utils/logger.js';

const logger = createLogger('errorHandler');

export function errorHandler(err, req, res, next) {
    // Log error
    logger.error({
        error: err.message,
        stack: err.stack,
        code: err.code,
        userId: req.user?.id,
        path: req.path,
        method: req.method,
        requestId: req.id
    });

    // Don't leak internal errors to client
    if (!err.isOperational) {
        return res.status(500).json({
            error: 'Internal server error',
            code: 'INTERNAL_ERROR',
            requestId: req.id
        });
    }

    // Send operational errors to client
    const response = {
        error: err.message,
        code: err.code,
        requestId: req.id
    };

    // Add additional details if available
    if (err.details) {
        response.details = err.details;
    }

    if (err.fields) {
        response.fields = err.fields;
    }

    res.status(err.statusCode).json(response);
}
