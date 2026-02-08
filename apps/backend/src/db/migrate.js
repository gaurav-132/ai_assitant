import { query } from './connection.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('migration');

const migrations = [
  {
    name: '001_initial_schema',
    up: async () => {
      await query(`
        -- Users table
        CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          email VARCHAR(255) UNIQUE NOT NULL,
          name VARCHAR(255),
          google_id VARCHAR(255) UNIQUE,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        );

        -- Connectors table
        CREATE TABLE IF NOT EXISTS connectors (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          type VARCHAR(50) NOT NULL,
          status VARCHAR(50) NOT NULL,
          access_token TEXT,
          refresh_token TEXT,
          token_expiry TIMESTAMP,
          metadata JSONB,
          last_sync_at TIMESTAMP,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          UNIQUE(user_id, type)
        );

        -- Documents table
        CREATE TABLE IF NOT EXISTS documents (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          connector_id UUID NOT NULL REFERENCES connectors(id) ON DELETE CASCADE,
          external_id VARCHAR(500) NOT NULL,
          title VARCHAR(500) NOT NULL,
          mime_type VARCHAR(100),
          file_size BIGINT,
          url TEXT,
          indexed_at TIMESTAMP,
          status VARCHAR(50) NOT NULL,
          error_message TEXT,
          metadata JSONB,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          UNIQUE(user_id, external_id)
        );

        -- Document chunks table
        CREATE TABLE IF NOT EXISTS document_chunks (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
          chunk_index INTEGER NOT NULL,
          qdrant_point_id UUID NOT NULL,
          text_preview TEXT,
          created_at TIMESTAMP DEFAULT NOW(),
          UNIQUE(document_id, chunk_index)
        );

        -- Chat sessions table
        CREATE TABLE IF NOT EXISTS chat_sessions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          title VARCHAR(500),
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        );

        -- Chat messages table
        CREATE TABLE IF NOT EXISTS chat_messages (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          role VARCHAR(50) NOT NULL,
          content TEXT NOT NULL,
          sources JSONB,
          created_at TIMESTAMP DEFAULT NOW()
        );

        -- Create indexes
        CREATE INDEX IF NOT EXISTS idx_connectors_user_id ON connectors(user_id);
        CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id);
        CREATE INDEX IF NOT EXISTS idx_documents_connector_id ON documents(connector_id);
        CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(status);
        CREATE INDEX IF NOT EXISTS idx_document_chunks_document_id ON document_chunks(document_id);
        CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_id ON chat_sessions(user_id);
        CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id ON chat_messages(session_id);
      `);
      logger.info('Migration 001_initial_schema completed');
    }
  },
  {
    name: '002_add_tokens_to_users',
    up: async () => {
      await query(`
        ALTER TABLE users 
        ADD COLUMN IF NOT EXISTS access_token TEXT,
        ADD COLUMN IF NOT EXISTS refresh_token TEXT;
      `);
      logger.info('Migration 002_add_tokens_to_users completed');
    }
  },
  {
    name: '003_separate_oauth_accounts',
    up: async () => {
      await query(`
        -- Create oauth_accounts table
        CREATE TABLE IF NOT EXISTS oauth_accounts (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          provider VARCHAR(50) NOT NULL,
          provider_user_id VARCHAR(255) NOT NULL,
          access_token TEXT,
          refresh_token TEXT,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          UNIQUE(provider, provider_user_id),
          UNIQUE(user_id, provider)
        );

        -- Create index
        CREATE INDEX IF NOT EXISTS idx_oauth_accounts_user_id ON oauth_accounts(user_id);

        -- Migrate existing data (if any)
        INSERT INTO oauth_accounts (user_id, provider, provider_user_id, access_token, refresh_token)
        SELECT id, 'google', google_id, access_token, refresh_token
        FROM users
        WHERE google_id IS NOT NULL;

        -- Remove columns from users table
        ALTER TABLE users 
        DROP COLUMN IF EXISTS google_id,
        DROP COLUMN IF EXISTS access_token,
        DROP COLUMN IF EXISTS refresh_token;
      `);
      logger.info('Migration 003_separate_oauth_accounts completed');
    }
  }
];

export async function runMigrations() {
  logger.info('Starting database migrations...');

  // Create migrations table if it doesn't exist
  await query(`
    CREATE TABLE IF NOT EXISTS migrations (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) UNIQUE NOT NULL,
      executed_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // Run each migration
  for (const migration of migrations) {
    const result = await query(
      'SELECT * FROM migrations WHERE name = $1',
      [migration.name]
    );

    if (result.rows.length === 0) {
      logger.info(`Running migration: ${migration.name}`);
      await migration.up();
      await query(
        'INSERT INTO migrations (name) VALUES ($1)',
        [migration.name]
      );
      logger.info(`✓ Migration ${migration.name} completed`);
    } else {
      logger.info(`⊘ Migration ${migration.name} already executed`);
    }
  }

  logger.info('All migrations completed successfully');
}

// Run migrations
runMigrations()
  .then(() => {
    logger.info('Migration script finished');
    process.exit(0);
  })
  .catch((error) => {
    logger.error('Migration failed', { error: error.message });
    process.exit(1);
  });
