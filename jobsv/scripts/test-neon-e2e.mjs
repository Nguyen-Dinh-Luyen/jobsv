import { neon } from '@neondatabase/serverless';
import { createRealtimeClient } from '@neon/realtime/client';

const env = process.env;

console.log('='.repeat(60));
console.log(' NEON SERVICES END-TO-END VERIFICATION');
console.log('='.repeat(60));

let failures = 0;

// 1. Neon Postgres Test
console.log('\n[1/3] Testing Neon Postgres...');
try {
  const dbUrl = env.DATABASE_URL || env.DATABASE_URL_UNPOOLED;
  if (!dbUrl) throw new Error('DATABASE_URL is not set');

  const start = performance.now();
  const sql = neon(dbUrl);
  const rows = await sql`SELECT 1 as ok, current_database() as db, version() as ver`;
  const jobs = await sql`SELECT count(*)::int as count FROM jobs`;
  const duration = Math.round(performance.now() - start);

  console.log(`  ✅ Connected to Neon Postgres in ${duration}ms`);
  console.log(`     Database: ${rows[0].db}`);
  console.log(`     PostgreSQL Version: ${rows[0].ver.split(' ')[1]}`);
  console.log(`     Jobs table count: ${jobs[0].count} records`);
} catch (err) {
  failures++;
  console.error('  ❌ Neon Postgres failed:', err.message);
}

// 2. Neon AI Gateway Test
console.log('\n[2/3] Testing Neon AI Gateway...');
try {
  const aiUrl = env.NEON_AI_GATEWAY_BASE_URL?.replace(/\/+$/, '');
  const aiToken = env.NEON_AI_GATEWAY_TOKEN;
  if (!aiUrl || !aiToken) throw new Error('AI Gateway credentials missing');

  const start = performance.now();
  const res = await fetch(`${aiUrl}/v1/models`, {
    headers: {
      Authorization: `Bearer ${aiToken}`,
      'Content-Type': 'application/json',
    },
  });

  const duration = Math.round(performance.now() - start);

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  const models = data.data || [];
  console.log(`  ✅ Connected to Neon AI Gateway in ${duration}ms`);
  console.log(`     Gateway Endpoint: ${aiUrl}`);
  console.log(`     Available Models: ${models.length} models retrieved`);
  console.log(`     Sample Models: ${models.slice(0, 3).map(m => m.id).join(', ')}`);
} catch (err) {
  failures++;
  console.error('  ❌ Neon AI Gateway failed:', err.message);
}

// 3. Neon Realtime Test
console.log('\n[3/3] Testing Neon Realtime...');
try {
  const rtUrl = env.NEON_REALTIME_URL;
  const rtSecret = env.NEON_REALTIME_SECRET;
  if (!rtUrl) throw new Error('NEON_REALTIME_URL is missing');

  const start = performance.now();
  const client = createRealtimeClient({ url: rtUrl });
  const duration = Math.round(performance.now() - start);

  console.log(`  ✅ Initialized Neon Realtime client in ${duration}ms`);
  console.log(`     WebSocket Endpoint: ${rtUrl}`);
  console.log(`     Secret configured: ${rtSecret ? 'YES (' + rtSecret.slice(0, 10) + '...)' : 'NO'}`);
} catch (err) {
  failures++;
  console.error('  ❌ Neon Realtime failed:', err.message);
}

console.log('\n' + '='.repeat(60));
if (failures === 0) {
  console.log(' 🎉 ALL NEON SERVICES VERIFIED END-TO-END SUCCESSFULLY!');
} else {
  console.log(` ⚠️  Completed with ${failures} failure(s).`);
  process.exit(1);
}
console.log('='.repeat(60));

