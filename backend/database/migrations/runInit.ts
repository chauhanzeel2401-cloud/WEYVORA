/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import 'dotenv/config';
import { pool } from '../../../src/db/index.ts';
import { initializeDatabase } from './initDatabase.ts';

async function main(): Promise<void> {
  try {
    const result = await initializeDatabase({ seedDefaults: true });
    console.log(
      `[WEYVORA DB] Standalone initialization complete. Tables present: ${result.existingTables.join(', ')}`
    );
    await pool.end();
    process.exit(0);
  } catch (err) {
    console.error('[WEYVORA DB] Standalone initialization failed:', err);
    await pool.end().catch(() => undefined);
    process.exit(1);
  }
}

void main();
