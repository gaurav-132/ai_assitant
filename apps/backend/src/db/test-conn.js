import pg from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

const { Pool } = pg;
const pool = new Pool({
    connectionString: "postgresql://admin:password@localhost:5432/ai_assistant"
});

async function test() {
    try {
        console.log("Connecting to database...");
        const res = await pool.query('SELECT NOW()');
        console.log("Success! Current time from DB:", res.rows[0].now);
        process.exit(0);
    } catch (err) {
        console.error("Connection failed:", err.message);
        process.exit(1);
    }
}

test();
