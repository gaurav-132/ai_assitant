/**
 * Add password field to users table
 * 
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function up(knex) {
    await knex.schema.table('users', (table) => {
        // Add password field (nullable because OAuth users won't have passwords)
        table.string('password', 255).nullable();
    });
}

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function down(knex) {
    await knex.schema.table('users', (table) => {
        // Remove password field
        table.dropColumn('password');
    });
}
