import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const KEEP_COLLECTIONS = new Set(['users', 'departments', 'systemsettings']);
const KEEP_UPLOAD_FILES = new Set([
  'brand-logo.jpg',
  'SPSG-Letterpad.pdf',
  'spsg-logo.jpg',
  'spsg-logo.png',
  'spsg-stamp.jpg',
  'spsg-stamp.png',
  'spsg-watermark.jpg',
  'spsg-watermark.png'
]);

const isDryRun = process.argv.includes('--dry-run');

async function run() {
  await connectDB();
  const db = mongoose.connection.db;
  const collections = await db.listCollections().toArray();

  console.log(`\n=== MongoDB Handover Reset (${isDryRun ? 'DRY RUN' : 'LIVE'}) ===`);
  for (const col of collections.sort((a, b) => a.name.localeCompare(b.name))) {
    const name = col.name;
    const count = await db.collection(name).countDocuments();
    if (KEEP_COLLECTIONS.has(name)) {
      console.log(`  [KEEP]   ${name}: ${count} docs`);
      continue;
    }
    if (isDryRun) {
      console.log(`  [WIPE]   ${name}: ${count} docs`);
    } else {
      const res = await db.collection(name).deleteMany({});
      console.log(`  [WIPED]  ${name}: deleted ${res.deletedCount} / ${count} docs`);
    }
  }

  const uploadsDir = path.resolve(__dirname, '../../uploads');
  console.log(`\n=== Local Uploads Cleanup (${uploadsDir}) ===`);
  if (fs.existsSync(uploadsDir)) {
    const entries = fs.readdirSync(uploadsDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(uploadsDir, entry.name);
      if (entry.isDirectory()) {
        const subFiles = fs.readdirSync(fullPath);
        for (const sub of subFiles) {
          if (sub === '.gitkeep') continue;
          const subPath = path.join(fullPath, sub);
          if (isDryRun) {
            console.log(`  [DEL]    ${entry.name}/${sub}`);
          } else {
            fs.rmSync(subPath, { recursive: true, force: true });
            console.log(`  [DELETED] ${entry.name}/${sub}`);
          }
        }
      } else if (KEEP_UPLOAD_FILES.has(entry.name)) {
        console.log(`  [KEEP]   ${entry.name}`);
      } else if (isDryRun) {
        console.log(`  [DEL]    ${entry.name}`);
      } else {
        fs.rmSync(fullPath, { force: true });
        console.log(`  [DELETED] ${entry.name}`);
      }
    }
  }

  await mongoose.disconnect();
  console.log('\nDone.');
}

run().catch((err) => {
  console.error('Reset failed:', err);
  process.exit(1);
});
