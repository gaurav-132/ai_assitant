export async function up(knex) {
    await knex.schema.table('users', (table) => {
        table.timestamp('last_login_at');
    });
}

export async function down(knex) {
    await knex.schema.table('users', (table) => {
        table.dropColumn('last_login_at');
    });
}
