try {
  const cv = require('./utils/opencv-shim');
  console.log('OpenCV binding loaded, version:', cv.version || cv.VERSION || 'unknown');
} catch (e) {
  console.error('opencv4nodejs load failed:', e && e.message ? e.message : e);
  process.exitCode = 1;
}
