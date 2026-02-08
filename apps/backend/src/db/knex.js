import knexLib from 'knex';
import knexConfig from '../../knexfile.js';

// Create Knex instance
const knex = knexLib(knexConfig);

export default knex;
