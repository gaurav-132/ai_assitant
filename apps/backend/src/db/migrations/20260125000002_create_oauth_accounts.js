/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function up(knex) {
    // Create oauth_accounts table
    await knex.schema.createTable('oauth_accounts', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        table.string('provider', 50).notNullable();
        table.string('provider_user_id', 255).notNullable();
        table.text('access_token');
        table.text('refresh_token');
        table.timestamps(true, true);
        table.unique(['provider', 'provider_user_id']);
        table.unique(['user_id', 'provider']);
    });

    // Create index
    await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_oauth_accounts_user_id ON oauth_accounts(user_id)');
}

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function down(knex) {
    await knex.schema.dropTableIfExists('oauth_accounts');
}
