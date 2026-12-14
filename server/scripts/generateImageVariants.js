/**
 * Generate WebP derivatives for existing originals.
 *
 * Default scope is gallery images referenced by the database.
 * Missing files are reported and skipped. Existing derivatives are skipped,
 * so the command can be stopped and run again.
 *
 *   node scripts/generateImageVariants.js --dry-run
 *   node scripts/generateImageVariants.js --limit 20
 *   node scripts/generateImageVariants.js --all-uploads
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const fs = require('fs');
const path = require('path');
const { generateVariants, isRasterFile, isVariantFile } = require('../services/imageVariants');

function readFlag(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return null;
  return process.argv[index + 1] || true;
}

async function gallerySourcePaths() {
  const { GalleryImage, Media, sequelize } = require('../models');
  const rows = await GalleryImage.findAll({
    attributes: ['id'],
    include: [{ model: Media, as: 'image', attributes: ['filePath'], required: true }],
  });
  await sequelize.close();
  const paths = [];
  for (const row of rows) {
    const filePath = row.image && row.image.filePath;
    if (!filePath || !filePath.startsWith('/uploads/')) continue;
    paths.push(path.join(__dirname, '..', filePath.replace(/^\//, '')));
  }
  return [...new Set(paths)];
}

function walkUploads() {
  const root = path.join(__dirname, '../uploads/images');
  const paths = [];
  const visit = (directory) => {
    if (!fs.existsSync(directory)) return;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(fullPath);
      else if (isRasterFile(fullPath) && !isVariantFile(fullPath)) paths.push(fullPath);
    }
  };
  visit(root);
  return paths;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const allUploads = process.argv.includes('--all-uploads');
  const limitValue = readFlag('--limit');
  const limit = limitValue && limitValue !== true ? parseInt(limitValue, 10) : null;

  const sources = allUploads ? walkUploads() : await gallerySourcePaths();
  const selected = Number.isFinite(limit) && limit > 0 ? sources.slice(0, limit) : sources;

  const report = {
    scope: allUploads ? 'all-uploads' : 'gallery',
    dryRun,
    candidates: selected.length,
    created: 0,
    skipped: 0,
    missing: 0,
    failed: 0,
    failures: [],
  };

  for (let index = 0; index < selected.length; index += 1) {
    const sourcePath = selected[index];
    const label = `${index + 1}/${selected.length}`;
    if (!fs.existsSync(sourcePath)) {
      report.missing += 1;
      console.log(`[${label}] missing ${sourcePath}`);
      continue;
    }
    if (dryRun) {
      report.skipped += 1;
      console.log(`[${label}] dry-run ${sourcePath}`);
      continue;
    }
    const result = await generateVariants(sourcePath);
    if (result.status === 'skipped') {
      report.skipped += 1;
    } else {
      report.created += result.created.length;
      report.skipped += result.skipped.length;
      report.failed += result.failed.length;
      if (result.failed.length) {
        report.failures.push({ sourcePath, failed: result.failed });
        console.error(`[${label}] failed ${sourcePath}`, result.failed);
      } else {
        console.log(`[${label}] ok created=${result.created.join(',') || '-'} skipped=${result.skipped.join(',') || '-'}`);
      }
    }
  }

  console.log(JSON.stringify(report, null, 2));
  if (report.failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
