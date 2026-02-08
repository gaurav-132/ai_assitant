import passport from 'passport';
import { AuthenticationError } from '../utils/errors.js';

export function requireAuth(req, res, next) {
    passport.authenticate('jwt', { session: false }, (err, user, info) => {
        // 1. Handle actual errors (DB, etc.)
        if (err) {
            return next(err);
        }

        // 2. Check for specific JWT failures from the 'info' object
        if (info) {
            if (info.name === 'TokenExpiredError') {
                return next(new AuthenticationError('Your session has expired. Please sign in again.'));
            }
            if (info.name === 'JsonWebTokenError') {
                return next(new AuthenticationError('Invalid authentication token.'));
            }
            if (info.message === 'No auth token') {
                return next(new AuthenticationError('Authentication token is missing.'));
            }
        }

        // 3. Finally check if user was successfully found
        if (!user) {
            return next(new AuthenticationError('Please sign in to continue.'));
        }

        req.user = user;
        req.userContext = {
            userId: user.id,
            email: user.email
        };

        next();
    })(req, res, next);
}

export function optionalAuth(req, res, next) {
    passport.authenticate('jwt', { session: false }, (err, user) => {
        if (user) {
            req.user = user;
            req.userContext = {
                userId: user.id,
                email: user.email
            };
        }
        next();
    })(req, res, next);
}
