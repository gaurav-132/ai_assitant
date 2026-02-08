import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { Strategy as JwtStrategy, ExtractJwt } from 'passport-jwt';
import knex from '../db/knex.js';
import { query } from '../db/connection.js';
import { createLogger } from '../utils/logger.js';
import connectorService from '../services/connectorService.js';

const logger = createLogger('passport');

// JWT Strategy Options
const jwtOptions = {
    jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
    secretOrKey: process.env.JWT_SECRET || 'your-default-secret-change-me'
};

// Configure JWT strategy
passport.use(new JwtStrategy(jwtOptions, async (jwtPayload, done) => {
    try {
        const user = await knex('users')
            .where('id', jwtPayload.sub)
            .first();

        if (user) {
            return done(null, user);
        } else {
            return done(null, false);
        }
    } catch (error) {
        return done(error, false);
    }
}));

// Configure Google OAuth strategy
passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL
},
    async (accessToken, refreshToken, params, profile, done) => {
        logger.info('Google OAuth Strategy initialized', {
            callbackURL: process.env.GOOGLE_CALLBACK_URL,
            clientID: process.env.GOOGLE_CLIENT_ID?.substring(0, 10) + '...'
        });
        try {
            const email = profile.emails[0].value;
            const googleId = profile.id;
            const name = profile.displayName;

            console.log("profile Log", profile);


            // Step 1: Check if OAuth account already exists
            const existingOAuthAccount = await knex('oauth_accounts')
                .where({
                    provider: 'google',
                    provider_user_id: googleId,
                })
                .first();

            let user;

            if (existingOAuthAccount) {
                // OAuth account exists - update tokens and get user
                await knex('oauth_accounts')
                    .where('id', existingOAuthAccount.id)
                    .update({
                        access_token: accessToken,
                        refresh_token: refreshToken || existingOAuthAccount.refresh_token,
                        updated_at: knex.fn.now()
                    });

                // Get the user
                user = await knex('users')
                    .where('id', existingOAuthAccount.user_id)
                    .first();

                // Update last login
                await knex('users')
                    .where('id', user.id)
                    .update({ last_login_at: knex.fn.now() });

                logger.info('User logged in via OAuth', { userId: user.id, email });

            } else {
                // Step 2: Check if user with same email exists (for account linking)
                const existingUser = await knex('users')
                    .where('email', email)
                    .first();

                if (existingUser) {
                    // Link OAuth to existing user
                    user = existingUser;
                    logger.info('Linking Google OAuth to existing user', { userId: user.id, email });
                } else {
                    // Step 3: Create new user first (without OAuth data)
                    const [newUser] = await knex('users')
                        .insert({
                            email,
                            name,
                            password: null, // OAuth users don't have passwords
                            last_login_at: knex.fn.now()
                        })
                        .returning('*');

                    user = newUser;
                    logger.info('New user created via OAuth', { userId: user.id, email });
                }

                // Step 4: Create OAuth account entry
                await knex('oauth_accounts').insert({
                    user_id: user.id,
                    provider: 'google',
                    provider_user_id: googleId,
                    access_token: accessToken,
                    refresh_token: refreshToken
                });

                logger.info('OAuth account created', { userId: user.id, provider: 'google' });
            }

            // Step 5: Automatically connect/update Google Drive connector
            try {
                const expiresIn = params.expires_in || 3600;
                const expiryDate = new Date(Date.now() + expiresIn * 1000);

                const finalRefreshToken = refreshToken || (existingOAuthAccount ? existingOAuthAccount.refresh_token : null);

                await connectorService.createGoogleDriveConnector(user.id, {
                    access_token: accessToken,
                    refresh_token: finalRefreshToken,
                    expiry_date: expiryDate
                });
                logger.info('Auto-connected Google Drive', { userId: user.id });
            } catch (err) {
                logger.error('Failed to auto-connect Drive', { error: err.message });
            }

            return done(null, user);
        } catch (error) {
            logger.error('Authentication error', {
                error: error.message,
                stack: error.stack,
                code: error.code
            });
            return done(error, null);
        }
    }
));

export default passport;
