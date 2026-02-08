import jwt from 'jsonwebtoken';
import passport from '../config/passport.js';

export class AuthController {
    // Initiate Google OAuth
    googleAuth() {
        return passport.authenticate('google', {
            scope: [
                'profile',
                'email'
            ],
            accessType: 'offline',
            prompt: 'consent'
        });
    }

    // Google OAuth callback
    googleAuthCallback() {
        return [
            passport.authenticate('google', {
                session: false,
                failureRedirect: `${process.env.FRONTEND_URL}/login?error=auth_failed`
            }),
            (req, res) => {
                // Successful authentication
                const token = jwt.sign(
                    { sub: req.user.id, email: req.user.email },
                    process.env.JWT_SECRET || 'your-default-secret-change-me',
                    { expiresIn: '5m' }
                );

                // Redirect to frontend with token
                // The frontend should store this token in localStorage or a secure cookie
                res.redirect(`${process.env.FRONTEND_URL}/auth/callback?token=${token}`);
            }
        ];
    }

    // Get current user
    getCurrentUser(req, res) {
        if (!req.user) {
            return res.status(401).json({ error: 'Not authenticated' });
        }
        res.json({
            user: {
                id: req.user.id,
                email: req.user.email,
                name: req.user.name,
                createdAt: req.user.created_at
            }
        });
    }

    // Logout
    logout(req, res) {
        // Since we are using stateless JWT, we just tell the client to delete the token
        res.json({ message: 'Logged out successfully. Please clear your token.' });
    }
}

export default new AuthController();
