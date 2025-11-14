/* eslint-disable no-console */
const path = require('path');
const { spawnSync } = require('child_process');
const { ensureOpenCvEnv } = require('../opencv-env');

console.log('🔧 Configuring OpenCV environment...');
const envResult = ensureOpenCvEnv();
if (!envResult.success) {
  console.error('OpenCV environment not configured:', envResult.message);
  console.error('Set OPENCV_ROOT to your installation (default C:\\opencv) and rerun.');
  process.exit(1);
}
console.log('   OPENCV_DIR =', process.env.OPENCV_DIR);

console.log('\n🔨 Rebuilding opencv4nodejs (this may take a few minutes)...');
process.env.BINDINGS_DEBUG = process.env.BINDINGS_DEBUG || '1';
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const result = spawnSync(npmCmd, ['rebuild', 'opencv4nodejs', '--build-from-source', '--loglevel', 'silly'], {
  stdio: 'inherit',
  cwd: path.join(__dirname, '..'),
  shell: process.platform === 'win32'
});

if (result.error) {
  console.error('\n✗ Failed to spawn npm:', result.error.message);
  process.exit(1);
}

if (result.status !== 0) {
  console.error('\n✗ npm rebuild failed with code', result.status);
  process.exit(result.status ?? 1);
}

console.log('\n✅ opencv4nodejs rebuilt successfully');


