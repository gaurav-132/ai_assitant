import knex from './src/db/knex.js';

async function syncMigrations() {
    try {
        console.log('🔄 Syncing migration systems...\n');

        // Create knex_migrations table if it doesn't exist
        const hasKnexMigrations = await knex.schema.hasTable('knex_migrations');
        if (!hasKnexMigrations) {
            console.log('Creating knex_migrations table...');
            await knex.schema.createTable('knex_migrations', (table) => {
                table.increments('id');
                table.string('name');
                table.integer('batch');
                table.timestamp('migration_time');
            });
        }

        // Mark old migrations as completed in Knex
        const oldMigrations = [
            '20260125000001_initial_schema.js',
            '20260125000002_create_oauth_accounts.js',
            '20260125000003_add_last_login_to_users.js'
        ];

        console.log('Marking existing migrations as completed...');
        for (const migration of oldMigrations) {
            const exists = await knex('knex_migrations').where({ name: migration }).first();
            if (!exists) {
                await knex('knex_migrations').insert({
                    name: migration,
                    batch: 1,
                    migration_time: new Date()
                });
                console.log(`  ✓ ${migration}`);
            }
        }

        console.log('\n✅ Migration sync complete!');
        console.log('\nYou can now run: npm run db:migrate');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

syncMigrations();
