import pg from 'pg';
const { Client } = pg;

async function test() {
    const client = new Client({
        user: 'admin',
        host: 'localhost',
        database: 'ai_assistant',
        password: 'password',
        port: 5432,
    });

    try {
        console.log('Connecting...');
        await client.connect();
        console.log('Connected successfully!');
        const res = await client.query('SELECT NOW()');
        console.log('Result:', res.rows[0]);
        await client.end();
        process.exit(0);
    } catch (err) {
        console.error('Connection failed:', err.message);
        process.exit(1);
    }
}

test();
