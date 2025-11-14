/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');

const projectRoot = path.join(__dirname, '..');
const vendorMacros = path.join(projectRoot, 'vendor', 'opencv4nodejs', 'macros.h');
const targetMacros = path.join(projectRoot, 'node_modules', 'opencv4nodejs', 'cc', 'macros.h');

function ensureMacros() {
  if (!fs.existsSync(vendorMacros)) {
    console.warn('⚠️  vendor/opencv4nodejs/macros.h not found. Skipping copy.');
    return;
  }
  try {
    fs.mkdirSync(path.dirname(targetMacros), { recursive: true });
    fs.copyFileSync(vendorMacros, targetMacros);
    console.log('✅ Patched opencv4nodejs macros header');
  } catch (err) {
    console.error('✗ Failed to copy macros.h:', err.message);
  }
}

ensureMacros();


