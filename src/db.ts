import { Pool } from "pg";
import { USE_MOCK_DATA } from "./config";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

if (!USE_MOCK_DATA) {
  pool.on("connect", () => {
    console.log("Database connected");
  });

  pool.on("error", (err) => {
    console.error("Database error:", err);
    process.exit(-1);
  });
}

export { pool };

// Export async function to query
export async function query(text: string, params?: any[]) {
  const client = await pool.connect();
  try {
    const result = await client.query(text, params);
    return result;
  } catch (err) {
    console.error("Query error:", err);
    throw err;
  } finally {
    client.release();
  }
}

// Export close function
export async function closeDB() {
  await pool.end();
}