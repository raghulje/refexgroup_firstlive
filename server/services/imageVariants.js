const fs = require('fs');
const path = require('path');

const RASTER_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const VARIANTS = [
  { name: 'thumb', max: 480, quality: 68 },
  { name: 'medium', max: 960, quality: 72 },
  { name: 'large', max: 1600, quality: 76 },
];

let sharpModule;

function loadSharp() {
  if (!sharpModule) {
    sharpModule = require('sharp');
    sharpModule.cache(false);
  }
  return sharpModule;
}

function isRasterFile(filePath) {
  return RASTER_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function isVariantFile(filePath) {
  return /__(thumb|medium|large)\.webp$/i.test(path.basename(filePath));
}

function variantAbsolutePath(originalAbsolutePath, name) {
  const directory = path.dirname(originalAbsolutePath);
  const base = path.basename(originalAbsolutePath, path.extname(originalAbsolutePath));
  return path.join(directory, `${base}__${name}.webp`);
}

/**
 * Build the public URL for a derivative without changing the stored original path.
 * /uploads/images/a/photo.jpg -> /uploads/images/a/photo__thumb.webp
 */
function variantPublicPath(filePath, name) {
  if (!filePath || typeof filePath !== 'string') return null;
  const ext = path.extname(filePath.split('?')[0]);
  if (!RASTER_EXTENSIONS.has(ext.toLowerCase())) return null;
  if (isVariantFile(filePath)) return filePath;
  const query = filePath.includes('?') ? filePath.slice(filePath.indexOf('?')) : '';
  const clean = filePath.split('?')[0];
  return `${clean.slice(0, -ext.length)}__${name}.webp${query}`;
}

async function writeVariant(sharp, sourcePath, destinationPath, variant) {
  const temporaryPath = `${destinationPath}.${process.pid}.tmp`;
  try {
    await sharp(sourcePath, {
      limitInputPixels: 250000000,
      sequentialRead: true,
      failOn: 'none',
    })
      .rotate()
      .resize({
        width: variant.max,
        height: variant.max,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({
        quality: variant.quality,
        alphaQuality: 80,
        effort: 4,
      })
      .toFile(temporaryPath);
    fs.renameSync(temporaryPath, destinationPath);
  } catch (error) {
    if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath);
    throw error;
  }
}

/**
 * Create WebP derivatives beside the original. Existing derivatives are left in place
 * unless force is set. The original file is never overwritten or deleted.
 */
async function generateVariants(sourcePath, options = {}) {
  const force = options.force === true;
  const only = options.only ? String(options.only).toLowerCase() : null;
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    return { status: 'missing', sourcePath };
  }
  if (!isRasterFile(sourcePath) || isVariantFile(sourcePath)) {
    return { status: 'skipped', sourcePath, reason: 'unsupported' };
  }

  const sharp = loadSharp();
  const created = [];
  const skipped = [];
  const failed = [];

  for (const variant of VARIANTS) {
    if (only && variant.name !== only) continue;
    const destination = variantAbsolutePath(sourcePath, variant.name);
    if (!force && fs.existsSync(destination)) {
      skipped.push(variant.name);
      continue;
    }
    try {
      await writeVariant(sharp, sourcePath, destination, variant);
      created.push(variant.name);
    } catch (error) {
      failed.push({ name: variant.name, message: error.message });
    }
  }

  return {
    status: failed.length ? 'partial' : 'ok',
    sourcePath,
    created,
    skipped,
    failed,
  };
}

const variantInflight = new Map();
const variantQueue = [];
let variantWorkers = 0;
const MAX_VARIANT_WORKERS = 2;

function enqueueVariant(task) {
  return new Promise((resolve, reject) => {
    variantQueue.push({ task, resolve, reject });
    drainVariantQueue();
  });
}

function drainVariantQueue() {
  while (variantWorkers < MAX_VARIANT_WORKERS && variantQueue.length > 0) {
    const job = variantQueue.shift();
    variantWorkers += 1;
    Promise.resolve()
      .then(job.task)
      .then(job.resolve, job.reject)
      .finally(() => {
        variantWorkers -= 1;
        drainVariantQueue();
      });
  }
}

/**
 * Create one missing derivative when a page requests it.
 * The original is never overwritten. Concurrent requests for the same file share one job.
 */
async function ensureVariantFile(variantAbsolute) {
  if (!variantAbsolute || fs.existsSync(variantAbsolute)) return fs.existsSync(variantAbsolute);
  const match = path.basename(variantAbsolute).match(/^(.*)__(thumb|medium|large)\.webp$/i);
  if (!match) return false;

  const source = ['.jpg', '.jpeg', '.png', '.webp']
    .map((extension) => path.join(path.dirname(variantAbsolute), `${match[1]}${extension}`))
    .find((candidate) => fs.existsSync(candidate) && !isVariantFile(candidate));
  if (!source) return false;

  let pending = variantInflight.get(variantAbsolute);
  if (!pending) {
    pending = enqueueVariant(() => generateVariants(source, { only: match[2].toLowerCase() }))
      .finally(() => variantInflight.delete(variantAbsolute));
    variantInflight.set(variantAbsolute, pending);
  }
  await pending;
  return fs.existsSync(variantAbsolute);
}

function scheduleVariantGeneration(sourcePath) {
  setImmediate(() => {
    generateVariants(sourcePath)
      .then((result) => {
        if (result.failed && result.failed.length) {
          console.error('[image-variants] generation failed', result.sourcePath, result.failed);
        }
      })
      .catch((error) => {
        console.error('[image-variants] generation failed', sourcePath, error.message);
      });
  });
}

module.exports = {
  VARIANTS,
  isRasterFile,
  isVariantFile,
  variantPublicPath,
  variantAbsolutePath,
  generateVariants,
  ensureVariantFile,
  scheduleVariantGeneration,
};
