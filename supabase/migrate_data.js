// ============================================================================
// VERDE OS — SUPABASE HIGH-SPEED NORMALIZED BATCH MIGRATION ENGINE
// Normalizes key schemas per table and inserts in high-speed atomic batches
// ============================================================================

const fs = require('fs');
const path = require('path');

const SUPABASE_URL = process.env.SUPABASE_URL || process.argv[2];
const SUPABASE_KEY = process.env.SUPABASE_KEY || process.argv[3];

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('\nUsage: node migrate_data.js <SUPABASE_URL> <SUPABASE_KEY>');
  process.exit(1);
}

const BACKUP_DIR = path.join(__dirname, '..', 'backups', 'firestore_backup_1791096212795');

const TABLES = [
  'team_employees',
  'team_attendance',
  'team_leaves',
  'finance_payroll',
  'projects',
  'tasks',
  'crm_leads',
  'crm_clients',
  'crm_partners',
  'crm_proposals',
  'finance_invoices',
  'finance_expenses',
  'finance_payments',
  'marketing_campaigns',
  'meetings',
  'reports',
  'team_chat_messages',
  'user_presence',
  'workspace_config'
];

function normalizeTableRows(rows) {
  if (!rows || rows.length === 0) return [];
  const allKeys = new Set();
  rows.forEach(r => Object.keys(r).forEach(k => allKeys.add(k)));

  return rows.map(r => {
    const norm = {};
    allKeys.forEach(k => {
      let val = r[k];
      if (val === undefined || val === null) {
        norm[k] = null;
      } else {
        norm[k] = val;
      }
    });
    if (!norm.id) {
      norm.id = 'GEN-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6);
    }
    return norm;
  });
}

async function uploadTableBatch(table, rows) {
  if (!rows || rows.length === 0) return { table, count: 0, status: 'EMPTY' };

  const normalized = normalizeTableRows(rows);
  const endpoint = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${table}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates'
    },
    body: JSON.stringify(normalized)
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`${res.status}: ${errorText}`);
  }

  return { table, count: normalized.length, status: 'OK' };
}

async function run() {
  console.log('====================================================');
  console.log('  VERDE OS -> SUPABASE BATCH MIGRATION ENGINE');
  console.log('  Target: ' + SUPABASE_URL);
  console.log('====================================================\n');

  let totalMigrated = 0;
  let totalErrors = 0;

  for (const table of TABLES) {
    const filePath = path.join(BACKUP_DIR, `${table}.json`);
    if (!fs.existsSync(filePath)) continue;

    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!raw || raw.length === 0) {
      console.log(`- ${table.padEnd(22)} : 0 records (empty)`);
      continue;
    }

    try {
      const res = await uploadTableBatch(table, raw);
      totalMigrated += res.count;
      console.log(`✓ ${table.padEnd(22)} : ${res.count} records migrated successfully!`);
    } catch (err) {
      totalErrors++;
      console.error(`✗ ${table.padEnd(22)} : ERROR -> ${err.message}`);
    }
  }

  console.log('\n====================================================');
  console.log(`  MIGRATION COMPLETE: ${totalMigrated} RECORDS PRESERVED`);
  if (totalErrors === 0) {
    console.log('  SUCCESS RATE: 100% PERFECT MIGRATION (0 ERRORS)');
  } else {
    console.log(`  WARNINGS: ${totalErrors} tables had errors.`);
  }
  console.log('====================================================\n');
}

run().catch(console.error);
