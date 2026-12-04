import "dotenv/config";
import { closeDB, pool } from "./db";

export async function runMigrations(): Promise<void> {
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
        eligibility TEXT,
        location VARCHAR(200),
        link TEXT,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await client.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS eligibility TEXT;`);
    await client.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS location VARCHAR(200);`);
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
        provider VARCHAR(200),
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
    await client.query(`ALTER TABLE scholarships ADD COLUMN IF NOT EXISTS provider VARCHAR(200);`);
    await client.query(`ALTER TABLE scholarships ADD COLUMN IF NOT EXISTS documents TEXT;`);
    await client.query(`ALTER TABLE scholarships ADD COLUMN IF NOT EXISTS category VARCHAR(100);`);
    console.log('Scholarships table created/verified');

    await client.query(`
      CREATE TABLE IF NOT EXISTS user_opportunity_tracking (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        opportunity_id INTEGER NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
        saved BOOLEAN NOT NULL DEFAULT FALSE,
        application_status VARCHAR(20),
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, opportunity_id),
        CONSTRAINT chk_opportunity_application_status CHECK (
          application_status IS NULL OR application_status IN ('Interested', 'Applied', 'Shortlisted', 'Rejected', 'Selected')
        )
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS user_scholarship_tracking (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        scholarship_id INTEGER NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
        saved BOOLEAN NOT NULL DEFAULT FALSE,
        application_status VARCHAR(20),
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, scholarship_id),
        CONSTRAINT chk_scholarship_application_status CHECK (
          application_status IS NULL OR application_status IN ('Interested', 'Applied', 'Shortlisted', 'Rejected', 'Selected')
        )
      );
    `);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_user_opportunity_tracking_saved ON user_opportunity_tracking(user_id, saved);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_user_scholarship_tracking_saved ON user_scholarship_tracking(user_id, saved);`);
    console.log('Per-user opportunity and scholarship tracking tables created/verified');

    await client.query(`
      CREATE TABLE IF NOT EXISTS user_integrations (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        platform VARCHAR(50) NOT NULL,
        platform_user_id VARCHAR(100),
        access_token TEXT,
        refresh_token TEXT,
        permissions JSONB DEFAULT '[]',
        status VARCHAR(20) DEFAULT 'pending',
        connected_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS user_preferences (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        theme VARCHAR(20) DEFAULT 'light',
        notification_settings JSONB DEFAULT '{}',
        ai_enabled BOOLEAN DEFAULT true,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS integration_data (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        integration_id INTEGER REFERENCES user_integrations(id),
        source_platform VARCHAR(50),
        platform_item_id VARCHAR(100),
        data_type VARCHAR(50),
        content JSONB,
        fetched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, source_platform, platform_item_id)
      );
    `);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_user_integrations_user_id ON user_integrations(user_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_integration_data_integration_id ON integration_data(integration_id);`);

    // Create indexes
    await client.query(`CREATE INDEX IF NOT EXISTS idx_assignments_user_id ON assignments(user_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_opportunities_user_id ON opportunities(user_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_scholarships_user_id ON scholarships(user_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_assignments_completed ON assignments(completed);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_tasks_completed ON tasks(completed);`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(200) NOT NULL,
        message TEXT NOT NULL,
        type VARCHAR(50) DEFAULT 'general',
        read BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, read);`);
    
    console.log('All indexes created/verified');

    console.log('\\nAll migrations completed successfully!');
  } finally {
    client.release();
  }
}

if (require.main === module) {
  runMigrations()
    .then(() => closeDB())
    .catch(async () => {
      console.error("Migration failed.");
      await closeDB();
      process.exitCode = 1;
    });
}