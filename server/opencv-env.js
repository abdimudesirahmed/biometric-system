const fs = require('fs');
const path = require('path');

const DEFAULT_OPENCV_ROOT = process.env.OPENCV_ROOT || 'C:\\opencv';

function addToPath(binPath) {
  if (!binPath) return;
  const currentPath = process.env.PATH || '';
  const parts = currentPath.split(path.delimiter).map(part => part.trim()).filter(Boolean);
  if (!parts.includes(binPath)) {
    process.env.PATH = `${binPath}${path.delimiter}${currentPath}`;
  }
}

function ensureOpenCvEnv(options = {}) {
  const root = options.root || DEFAULT_OPENCV_ROOT;
  let buildPath = options.buildPath || process.env.OPENCV_DIR;
  if (!buildPath || !fs.existsSync(buildPath)) {
    buildPath = path.join(root, 'build');
  }
  if (!fs.existsSync(buildPath)) {
    return { success: false, message: `OpenCV build path not found at ${buildPath}` };
  }

  const includeDir = path.join(buildPath, 'include');
  const libDir = path.join(buildPath, 'x64', 'vc16', 'lib');
  const binDir = path.join(buildPath, 'x64', 'vc16', 'bin');

  process.env.OPENCV_DIR = buildPath;
  process.env.OPENCV4NODEJS_OPENCV_DIR = buildPath;
  if (fs.existsSync(includeDir)) {
    process.env.OPENCV_INCLUDE_DIR = includeDir;
  }
  if (fs.existsSync(libDir)) {
    process.env.OPENCV_LIB_DIR = libDir;
  }
  if (fs.existsSync(binDir)) {
    process.env.OPENCV_BIN_DIR = binDir;
    addToPath(binDir);
  }
  process.env.OPENCV4NODEJS_DISABLE_AUTOBUILD = process.env.OPENCV4NODEJS_DISABLE_AUTOBUILD || '1';

  return { success: true, buildPath };
}

module.exports = {
  ensureOpenCvEnv,
  DEFAULT_OPENCV_ROOT
};


