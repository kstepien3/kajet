import { Pool } from 'pg';

let sharedPool: Pool | null = null;

function getE2EDatabaseUrl(): string {
  const rawUrl = process.env['E2E_DATABASE_URL'] ?? process.env['DATABASE_URL'];
  const url = rawUrl?.trim();
  if (!url) {
    throw new Error('E2E_DATABASE_URL or DATABASE_URL must be set for Web E2E database helpers.');
  }
  return url;
}

function getPool(): Pool {
  sharedPool ??= new Pool({ connectionString: getE2EDatabaseUrl() });
  return sharedPool;
}

export async function deleteUsersByEmails(emails: readonly string[]): Promise<void> {
  const normalized = [...new Set(emails.map(email => email.trim().toLowerCase()).filter(Boolean))];
  if (normalized.length === 0) {
    return;
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    const userRows = await client.query<{ id: string; active_household_id: string | null }>(
      'SELECT id, active_household_id FROM users WHERE LOWER(email) = ANY($1::text[])',
      [normalized]
    );

    const userIds = userRows.rows.map(row => row.id);
    const activeHouseholdIds = userRows.rows
      .map(row => row.active_household_id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);

    let memberHouseholdIds: string[] = [];
    if (userIds.length > 0) {
      const memberRows = await client.query<{ household_id: string }>(
        'SELECT DISTINCT household_id FROM household_members WHERE user_id = ANY($1::uuid[])',
        [userIds]
      );
      memberHouseholdIds = memberRows.rows.map(row => row.household_id);
      await client.query('DELETE FROM products WHERE owner_user_id = ANY($1::uuid[])', [userIds]);
      await client.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
    }

    const householdIds = [...new Set([...activeHouseholdIds, ...memberHouseholdIds])];
    if (householdIds.length > 0) {
      await client.query(
        `DELETE FROM households
         WHERE id = ANY($1::uuid[])
           AND NOT EXISTS (
             SELECT 1 FROM household_members hm WHERE hm.household_id = households.id
           )`,
        [householdIds]
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function closeE2EDbPool(): Promise<void> {
  if (sharedPool) {
    const pool = sharedPool;
    sharedPool = null;
    await pool.end();
  }
}
