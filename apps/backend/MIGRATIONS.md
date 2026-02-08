# Database Migrations Guide

This project uses **Knex.js** for database migrations with separate migration files.

## Migration Commands

### Run Migrations
```bash
npm run db:migrate
```

### Check Migration Status
```bash
npm run db:migrate:status
```

### Rollback Last Migration
```bash
npm run db:migrate:rollback
```

### Create New Migration
```bash
npm run db:migrate:make migration_name
```

## Migration Files

Migrations are located in `src/db/migrations/` with timestamp prefixes:
- `20260125000001_initial_schema.js` - Initial database schema
- `20260125000002_create_oauth_accounts.js` - OAuth accounts table

## Creating a New Migration

1. Run the command:
   ```bash
   npm run db:migrate:make add_new_feature
   ```

2. Edit the generated file in `src/db/migrations/`

3. Implement `up()` and `down()` functions:
   ```javascript
   export async function up(knex) {
     // Your migration logic
     await knex.schema.createTable('table_name', (table) => {
       // Define columns
     });
   }

   export async function down(knex) {
     // Rollback logic
     await knex.schema.dropTableIfExists('table_name');
   }
   ```

4. Run the migration:
   ```bash
   npm run db:migrate
   ```

## Best Practices

1. **Never modify existing migrations** that have been run in production
2. **Always provide a `down()` function** for rollback capability
3. **Test migrations locally** before deploying
4. **Use descriptive names** for migration files
5. **Keep migrations small** - one logical change per migration

## Migration Tracking

Knex tracks migrations in the `knex_migrations` table automatically.
