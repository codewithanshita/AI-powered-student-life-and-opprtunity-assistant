const { Pool } = require('pg');
require('dotenv').config();

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required to run migrations.');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

async function runMigrations() {
  const client = await pool.connect();
  
  try {
    // Create users table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(20) DEFAULT 'student',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Users table created/verified');

    await client.query(`
      CREATE TABLE IF NOT EXISTS user_sessions (
        id UUID PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_user_sessions_expiry ON user_sessions(expires_at);`);
    console.log('User sessions table created/verified');

    // Create assignments table
    await client.query(`
      CREATE TABLE IF NOT EXISTS assignments (
        id SERIAL PRIMARY KEY,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        due_date TIMESTAMP NOT NULL,
        category VARCHAR(50),
        completed BOOLEAN DEFAULT FALSE,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Assignments table created/verified');

    // Create opportunities table
    await client.query(`
      CREATE TABLE IF NOT EXISTS opportunities (
        id SERIAL PRIMARY KEY,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        deadline TIMESTAMP NOT NULL,
        category VARCHAR(50),
        source VARCHAR(100),
        link TEXT,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Opportunities table created/verified');

    // Create tasks table
    await client.query(`
      CREATE TABLE IF NOT EXISTS tasks (
        id SERIAL PRIMARY KEY,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        due_date TIMESTAMP NOT NULL,
        priority VARCHAR(20) DEFAULT 'Medium',
        category VARCHAR(100),
        completed BOOLEAN DEFAULT FALSE,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await client.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS category VARCHAR(100);`);
    console.log('Tasks table created/verified');

    // Create scholarships table
    await client.query(`
      CREATE TABLE IF NOT EXISTS scholarships (
        id SERIAL PRIMARY KEY,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        amount VARCHAR(100),
        deadline TIMESTAMP NOT NULL,
        eligibility TEXT,
        documents TEXT,
        state VARCHAR(50),
        category VARCHAR(100),
        link TEXT,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await client.query(`ALTER TABLE scholarships ADD COLUMN IF NOT EXISTS documents TEXT;`);
    await client.query(`ALTER TABLE scholarships ADD COLUMN IF NOT EXISTS category VARCHAR(100);`);
    console.log('Scholarships table created/verified');

    // Create indexes
    await client.query(`CREATE INDEX IF NOT EXISTS idx_assignments_user_id ON assignments(user_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_opportunities_user_id ON opportunities(user_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_scholarships_user_id ON scholarships(user_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_assignments_completed ON assignments(completed);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_tasks_completed ON tasks(completed);`);
    
    console.log('All indexes created/verified');

    // Insert default user
    await client.query(`
      INSERT INTO users (name, email, password, role)
      VALUES ('Test Student', 'student@example.com', '$2a$10$N.zQe9q0YZ5J6t8Kz.1g7eC.QmR/.Vx6mWy8Y8fGQ5e9Ie.gXUOS2', 'student')
      ON CONFLICT (email) DO NOTHING;
    `);
    console.log('Default user created/verified');

    console.log('\nAll migrations completed successfully!');
  } catch (err) {
    console.error('Migration error:', err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runMigrations();