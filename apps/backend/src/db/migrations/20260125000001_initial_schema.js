/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function up(knex) {
    // Users table
    await knex.schema.createTable('users', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.string('email', 255).unique().notNullable();
        table.string('name', 255);
        table.timestamps(true, true);
    });

    // Connectors table
    await knex.schema.createTable('connectors', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        table.string('type', 50).notNullable();
        table.string('status', 50).notNullable();
        table.text('access_token');
        table.text('refresh_token');
        table.timestamp('token_expiry');
        table.jsonb('metadata');
        table.timestamp('last_sync_at');
        table.timestamps(true, true);
        table.unique(['user_id', 'type']);
    });

    // Documents table
    await knex.schema.createTable('documents', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        table.uuid('connector_id').notNullable().references('id').inTable('connectors').onDelete('CASCADE');
        table.string('external_id', 500).notNullable();
        table.string('title', 500).notNullable();
        table.string('mime_type', 100);
        table.bigInteger('file_size');
        table.text('url');
        table.timestamp('indexed_at');
        table.string('status', 50).notNullable();
        table.text('error_message');
        table.jsonb('metadata');
        table.timestamps(true, true);
        table.unique(['user_id', 'external_id']);
    });

    // Document chunks table
    await knex.schema.createTable('document_chunks', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('document_id').notNullable().references('id').inTable('documents').onDelete('CASCADE');
        table.integer('chunk_index').notNullable();
        table.uuid('qdrant_point_id').notNullable();
        table.text('text_preview');
        table.timestamp('created_at').defaultTo(knex.fn.now());
        table.unique(['document_id', 'chunk_index']);
    });

    // Chat sessions table
    await knex.schema.createTable('chat_sessions', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        table.string('title', 500);
        table.timestamps(true, true);
    });

    // Chat messages table
    await knex.schema.createTable('chat_messages', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('session_id').notNullable().references('id').inTable('chat_sessions').onDelete('CASCADE');
        table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        table.string('role', 50).notNullable();
        table.text('content').notNullable();
        table.jsonb('sources');
        table.timestamp('created_at').defaultTo(knex.fn.now());
    });

    // Create indexes
    await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_connectors_user_id ON connectors(user_id)');
    await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id)');
    await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_documents_connector_id ON documents(connector_id)');
    await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(status)');
    await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_document_chunks_document_id ON document_chunks(document_id)');
    await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_id ON chat_sessions(user_id)');
    await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id ON chat_messages(session_id)');
}

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function down(knex) {
    await knex.schema.dropTableIfExists('chat_messages');
    await knex.schema.dropTableIfExists('chat_sessions');
    await knex.schema.dropTableIfExists('document_chunks');
    await knex.schema.dropTableIfExists('documents');
    await knex.schema.dropTableIfExists('connectors');
    await knex.schema.dropTableIfExists('users');
}
