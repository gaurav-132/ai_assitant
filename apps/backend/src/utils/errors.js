// Base error class
export class AppError extends Error {
    constructor(message, statusCode, code) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}

// Specific error types
export class AuthenticationError extends AppError {
    constructor(message = 'Authentication failed') {
        super(message, 401, 'AUTH_ERROR');
    }
}

export class AuthorizationError extends AppError {
    constructor(message = 'Access denied') {
        super(message, 403, 'FORBIDDEN');
    }
}

export class ConnectorError extends AppError {
    constructor(message, details = {}) {
        super(message, 502, 'CONNECTOR_ERROR');
        this.details = details;
    }
}

export class IndexingError extends AppError {
    constructor(message, documentId = null) {
        super(message, 500, 'INDEXING_ERROR');
        this.documentId = documentId;
    }
}

export class QueryError extends AppError {
    constructor(message) {
        super(message, 500, 'QUERY_ERROR');
    }
}

export class RateLimitError extends AppError {
    constructor(message = 'Rate limit exceeded') {
        super(message, 429, 'RATE_LIMIT');
    }
}

export class ValidationError extends AppError {
    constructor(message, fields = {}) {
        super(message, 400, 'VALIDATION_ERROR');
        this.fields = fields;
    }
}

export class NotFoundError extends AppError {
    constructor(message = 'Resource not found') {
        super(message, 404, 'NOT_FOUND');
    }
}
