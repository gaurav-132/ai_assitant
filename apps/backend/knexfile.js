import dotenv from 'dotenv';

dotenv.config();

export default {
    client: 'pg',
    connection: process.env.DATABASE_URL,
    migrations: {
        directory: './src/db/migrations',
        tableName: 'knex_migrations',
        extension: 'js',
        loadExtensions: ['.js']
    },
    seeds: {
        directory: './src/db/seeds'
    },
    pool: {
        min: 2,
        max: 10
    }
};
