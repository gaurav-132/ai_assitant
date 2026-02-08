import knex from './src/db/knex.js';

async function checkDatabase() {
    try {
        console.log('Checking database tables...\n');

        // Check if tables exist
        const tables = await knex.raw(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `);

        console.log('Existing tables:');
        tables.rows.forEach(row => console.log(`  - ${row.table_name}`));

        console.log('\nChecking migrations table...');
        const hasMigrationsTable = tables.rows.some(row =>
            row.table_name === 'migrations' || row.table_name === 'knex_migrations'
        );

        if (hasMigrationsTable) {
            console.log('\nMigrations found. Checking status...');
            try {
                const oldMigrations = await knex('migrations').select('*');
                console.log('Old migrations:', oldMigrations.length);
            } catch (e) {
                console.log('Old migrations table not accessible');
            }

            try {
                const knexMigrations = await knex('knex_migrations').select('*');
                console.log('Knex migrations:', knexMigrations.length);
            } catch (e) {
                console.log('Knex migrations table not accessible');
            }
        }

        console.log('\n✅ Database check complete');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error.message);
        process.exit(1);
    }
}

checkDatabase();
