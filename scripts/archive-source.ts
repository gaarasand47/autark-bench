import fs from 'fs';
import path from 'path';
import AdmZip from 'adm-zip';

const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_ZIP = path.join(ROOT_DIR, 'autark-source.zip');

const FORBIDDEN_PATTERNS = [
  /^\.env/,
  /\.autark\/?/,
  /vault\.json$/,
  /\.db$/,
  /\.db-wal$/,
  /\.db-shm$/,
  /\.pem$/,
  /\.key$/,
  /\.crt$/,
  /^node_modules\/?/,
  /^coverage\/?/,
  /^dist\/?/,
  /^build(\/|$)/,
  /^\.git(\/|$)/,
  /^secrets(\/|$)/,
  /^credentials(\/|$)/
];

function isForbidden(filePath: string): boolean {
  const relativePath = path.relative(ROOT_DIR, filePath).replace(/\\/g, '/');
  return FORBIDDEN_PATTERNS.some(pattern => pattern.test(relativePath) || pattern.test(path.basename(relativePath)));
}

function scanForForbidden(dir: string) {
  const items = fs.readdirSync(dir);
  for (const item of items) {
    const fullPath = path.join(dir, item);
    if (isForbidden(fullPath)) {
      throw new Error(`[FATAL] Sensitive or forbidden file detected during archive preparation: ${fullPath}`);
    }
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      scanForForbidden(fullPath);
    }
  }
}

async function createArchive() {
  console.log(`[Archive] Preparing to archive source code from ${ROOT_DIR}...`);

  // Target directories to include
  const targets = ['src', 'scripts', 'package.json', 'tsconfig.json', 'jest.config.js'];

  for (const target of targets) {
    const fullPath = path.join(ROOT_DIR, target);
    if (fs.existsSync(fullPath)) {
      const stat = fs.statSync(fullPath);
      if (isForbidden(fullPath)) {
        throw new Error(`[FATAL] Target inclusion is forbidden: ${fullPath}`);
      }
      if (stat.isDirectory()) {
        scanForForbidden(fullPath);
      }
    }
  }

  console.log(`[Archive] Security scan passed. No forbidden files detected in targets.`);

  const zip = new AdmZip();

  for (const target of targets) {
    const fullPath = path.join(ROOT_DIR, target);
    if (fs.existsSync(fullPath)) {
      const stat = fs.statSync(fullPath);
      if (stat.isDirectory()) {
        zip.addLocalFolder(fullPath, target);
      } else {
        zip.addLocalFile(fullPath);
      }
    }
  }

  zip.writeZip(OUTPUT_ZIP);
  console.log(`[Archive] Successfully created archive: ${OUTPUT_ZIP}`);
}

createArchive().catch(err => {
  console.error(err.message);
  process.exit(1);
});
