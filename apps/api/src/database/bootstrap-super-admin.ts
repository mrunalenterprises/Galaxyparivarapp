import 'reflect-metadata';
import { Pool } from 'pg';
import * as bcrypt from 'bcryptjs';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

async function bootstrap(): Promise<void> {
  const databaseUrl = required('DATABASE_URL');
  const mobile = required('SUPER_ADMIN_MOBILE');
  const password = required('SUPER_ADMIN_PASSWORD');
  const fullName = required('SUPER_ADMIN_NAME');
  const societyName = process.env.SOCIETY_NAME?.trim() || 'Galaxy Parivar';

  if (!/^\\+?[0-9]{10,15}$/.test(mobile)) throw new Error('SUPER_ADMIN_MOBILE must be a valid 10–15 digit mobile number');
  if (password.length < 12) throw new Error('SUPER_ADMIN_PASSWORD must be at least 12 characters');

  const pool = new Pool({ connectionString: databaseUrl, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let societyId = process.env.SOCIETY_ID?.trim();
    if (societyId) {
      const society = await client.query('SELECT id FROM societies WHERE id = $1', [societyId]);
      if (!society.rows[0]) throw new Error('SOCIETY_ID does not match an existing society');
    } else {
      if (process.env.CREATE_INITIAL_SOCIETY !== 'true') {
        throw new Error('Set SOCIETY_ID for an existing society, or CREATE_INITIAL_SOCIETY=true for a new empty database');
      }
      const existing = await client.query('SELECT id FROM societies LIMIT 1');
      if (existing.rows.length) throw new Error('A society already exists. Set SOCIETY_ID instead of creating another one');
      const created = await client.query(
        'INSERT INTO societies(name, timezone, default_language) VALUES ($1, $2, $3) RETURNING id',
        [societyName, 'Asia/Kolkata', 'mr'],
      );
      societyId = created.rows[0].id;
      for (const [index, code] of ['A', 'B', 'C', 'C1', 'C2', 'C3'].entries()) {
        await client.query(
          'INSERT INTO wings(society_id, code, name, sort_order) VALUES ($1, $2, $3, $4) ON CONFLICT (society_id, code) DO NOTHING',
          [societyId, code, `${code} Wing`, index + 1],
        );
      }
    }

    let user = await client.query('SELECT id FROM users WHERE mobile_number = $1 LIMIT 1', [mobile]);
    let userId: string;
    if (user.rows[0]) {
      userId = user.rows[0].id;
    } else {
      const passwordHash = await bcrypt.hash(password, 12);
      const inserted = await client.query(
        'INSERT INTO users(mobile_number, password_hash, full_name, preferred_language) VALUES ($1, $2, $3, $4) RETURNING id',
        [mobile, passwordHash, fullName, 'mr'],
      );
      userId = inserted.rows[0].id;
    }

    const role = await client.query(
      `INSERT INTO roles(society_id, code, name, is_system_role)
       VALUES ($1, 'super_admin', 'Super Admin', TRUE)
       ON CONFLICT (society_id, code) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [societyId],
    );
    await client.query(
      `INSERT INTO role_permissions(role_id, permission_id)
       SELECT $1, id FROM permissions
       ON CONFLICT (role_id, permission_id) DO NOTHING`,
      [role.rows[0].id],
    );
    await client.query(
      `INSERT INTO user_roles(user_id, role_id, society_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, role_id, society_id) DO NOTHING`,
      [userId, role.rows[0].id, societyId],
    );

    await client.query('COMMIT');
    process.stdout.write(`Super Admin bootstrap complete. Society ID: ${societyId}\\n`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

bootstrap().catch((error: unknown) => {
  process.stderr.write((error instanceof Error ? error.message : String(error)) + '\\n');
  process.exitCode = 1;
});
