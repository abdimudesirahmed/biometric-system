const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { ensureOpenCvEnv, DEFAULT_OPENCV_ROOT } = require('../opencv-env');

const CASCADE_FILE = 'haarcascade_frontalface_default.xml';
let faceCascade;
let cv = null;

// Allow tests to skip strict biometric validation when set in the environment
const SKIP_VALIDATION = process.env.SKIP_BIOMETRIC_VALIDATION === 'true';

const envResult = ensureOpenCvEnv();
if (!envResult.success) {
  console.warn(envResult.message);
}

try {
  // eslint-disable-next-line global-require
  cv = require('./opencv-shim');
} catch (err) {
  console.error('OpenCV binding failed to load. Ensure OpenCV is installed and env variables are set.', err.message);
  cv = null;
}

function hasOpenCv() {
  if (!cv) {
    console.error('OpenCV not available. Install opencv4nodejs or configure existing OpenCV.');
    return false;
  }
  return true;
}

function ensureLocalCascade() {
  const localModelsDir = path.join(__dirname, '../models');
  const localCascadePath = path.join(localModelsDir, CASCADE_FILE);
  if (fs.existsSync(localCascadePath)) {
    return localCascadePath;
  }

  const defaultCascade = path.join(DEFAULT_OPENCV_ROOT, 'build', 'etc', 'haarcascades', CASCADE_FILE);
  if (fs.existsSync(defaultCascade)) {
    try {
      fs.mkdirSync(localModelsDir, { recursive: true });
      fs.copyFileSync(defaultCascade, localCascadePath);
      return localCascadePath;
    } catch (err) {
      console.warn('Unable to copy Haar cascade locally:', err.message);
    }
  }
  return null;
}

function resolveCascadePath() {
  if (!cv) return null;
  const candidates = [];
  if (cv.HAAR_FRONTALFACE_ALT2) {
    candidates.push(cv.HAAR_FRONTALFACE_ALT2);
  }
  if (process.env.OPENCV_DIR) {
    candidates.push(path.resolve(process.env.OPENCV_DIR, '..', 'etc', 'haarcascades', CASCADE_FILE));
  }
  const ensured = ensureLocalCascade();
  if (ensured) {
    candidates.push(ensured);
  }

  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    } catch (err) {
      // ignore
    }
  }

  return null;
}

function ensureFaceCascade() {
  if (!hasOpenCv()) {
    return null;
  }
  if (faceCascade) {
    return faceCascade;
  }
  const cascadePath = resolveCascadePath();
  if (!cascadePath) {
    console.error('Unable to locate Haar cascade for face detection.');
    return null;
  }
  try {
    faceCascade = new cv.CascadeClassifier(cascadePath);
  } catch (err) {
    console.error('Failed to load face cascade:', err.message);
    faceCascade = null;
  }
  return faceCascade;
}

async function decodeToGray(buffer) {
  if (!hasOpenCv()) {
    throw new Error('OpenCV not available');
  }
  const processed = await sharp(buffer)
    .resize(800, 800, { fit: 'inside', withoutEnlargement: true })
    .toFormat('jpeg')
    .toBuffer();
  const mat = cv.imdecode(processed);
  return mat.bgrToGray();
}

function computeOrbDescriptors(grayMat) {
  const orb = new cv.ORBDetector();
  const keypoints = orb.detect(grayMat);
  if (keypoints.length === 0) {
    return { keypoints, descriptors: null };
  }
  const descriptors = orb.compute(grayMat, keypoints);
  return { keypoints, descriptors };
}

/**
 * Compute and serialize ORB descriptors for storage.
 * Returns an object { rows, cols, descriptors: [[...], [...]] }
 */
async function computeSerializedDescriptors(buffer) {
  if (!hasOpenCv()) {
    throw new Error('OpenCV required to compute descriptors');
  }
  const gray = await decodeToGray(buffer);
  const { descriptors } = computeOrbDescriptors(gray);
  if (!descriptors) {
    return { rows: 0, cols: 0, descriptors: [] };
  }
  const rows = descriptors.rows;
  const cols = descriptors.cols;
  const data = descriptors.getData(); // Buffer or TypedArray
  const arr = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) {
      row.push(data[r * cols + c]);
    }
    arr.push(row);
  }
  return { rows, cols, descriptors: arr };
}

function matFromSerialized(serialized) {
  if (!serialized || !serialized.descriptors || !serialized.rows || !serialized.cols) return null;
  const rows = serialized.rows;
  const cols = serialized.cols;
  // Flatten descriptors
  const flat = new Uint8Array(rows * cols);
  for (let r = 0; r < rows; r++) {
    const row = serialized.descriptors[r] || [];
    for (let c = 0; c < cols; c++) {
      flat[r * cols + c] = row[c] || 0;
    }
  }
  try {
    return new cv.Mat(rows, cols, cv.CV_8U, Buffer.from(flat));
  } catch (err) {
    return null;
  }
}

function compareSerializedDescriptors(a, b) {
  try {
    if (!a || !b) return { match: false, distance: Infinity, matchRatio: 0, matches: 0 };
    const matA = matFromSerialized(a);
    const matB = matFromSerialized(b);
    if (!matA || !matB) return { match: false, distance: Infinity, matchRatio: 0, matches: 0 };
    const { good, ratio, normalizedDist } = matchDescriptors(matA, matB);
    return { match: ratio > 0 && isFinite(normalizedDist) ? (ratio >= 0.05 && normalizedDist <= 0.9) : false, distance: normalizedDist, matchRatio: ratio, matches: good.length };
  } catch (err) {
    return { match: false, distance: Infinity, matchRatio: 0, matches: 0, error: err.message };
  }
}

function matchDescriptors(descriptorsA, descriptorsB) {
  if (!descriptorsA || !descriptorsB) {
    return { good: [], ratio: 0, normalizedDist: Infinity };
  }
  const bf = new cv.BFMatcher(cv.NORM_HAMMING, false);
  let knn = [];
  try {
    knn = bf.knnMatch(descriptorsA, descriptorsB, 2);
  } catch (e) {
    return { good: [], ratio: 0, normalizedDist: Infinity };
  }
  const good = knn.filter(m => m.length === 2 && m[0].distance < 0.75 * m[1].distance).map(m => m[0]);
  const totalPossible = Math.max(descriptorsA.rows || 0, descriptorsB.rows || 0);
  const ratio = totalPossible > 0 ? good.length / totalPossible : 0;
  const avgDist = good.length > 0 ? good.reduce((s, m) => s + m.distance, 0) / good.length : Infinity;
  const normalizedDist = isFinite(avgDist) ? avgDist / 100 : Infinity; // approx scale 0..1
  return { good, ratio, normalizedDist };
}

/**
 * Validate if image contains a face
 */
async function validateFaceImage(buffer) {
  try {
    if (SKIP_VALIDATION) {
      console.warn('SKIP_BIOMETRIC_VALIDATION is set — bypassing face validation');
      return true;
    }
    if (!hasOpenCv()) return false;
    const cascade = ensureFaceCascade();
    if (!cascade) {
      console.warn('Face cascade not available — using ORB-keypoint fallback for face validation');
      // Fallback: use ORB keypoint density heuristic
      const grayFb = await decodeToGray(buffer);
      const { keypoints } = computeOrbDescriptors(grayFb);
      const kpCount = keypoints ? keypoints.length : 0;
      // Accept if reasonable number of keypoints found (tunable)
      return kpCount >= 40;
    }
    const gray = await decodeToGray(buffer);
    const detectionResult = cascade.detectMultiScale(gray, 1.1, 4, 0, new cv.Size(80, 80));
    const faces = detectionResult.objects || [];
    if (!faces.length) {
      return false;
    }
    const frameArea = gray.rows * gray.cols;
    let bestFace = faces[0];
    let bestArea = bestFace.width * bestFace.height;
    faces.forEach((face) => {
      const area = face.width * face.height;
      if (area > bestArea) {
        bestArea = area;
        bestFace = face;
      }
    });
    const areaRatio = bestArea / frameArea;
    const largeFaceCount = faces.filter(face => (face.width * face.height) / frameArea >= 0.05).length;
    // Relaxed: require at least one reasonably sized face and allow up to 2 large faces
    const pass = areaRatio >= 0.05 && largeFaceCount <= 2;
    console.debug('Face validation:', { faces: faces.length, bestArea, frameArea, areaRatio, largeFaceCount, pass });
    return pass;
  } catch (error) {
    console.error('Error validating face image:', error);
    return false;
  }
}

/**
 * Validate if image is a fingerprint (simplified validation)
 */
async function validateFingerprintImage(buffer) {
  try {
    if (SKIP_VALIDATION) {
      console.warn('SKIP_BIOMETRIC_VALIDATION is set — bypassing fingerprint validation');
      return true;
    }
    if (!hasOpenCv()) return false;
    const gray = await decodeToGray(buffer);
    const resized = gray.resize(new cv.Size(512, 512));
    const enhanced = resized.equalizeHist();
    const blurred = enhanced.gaussianBlur(new cv.Size(5, 5), 1.2);
    const edges = blurred.canny(60, 150);
    const totalPixels = edges.rows * edges.cols;
    const edgeDensity = edges.countNonZero() / totalPixels;
    const { mean, stddev } = enhanced.meanStdDev();
    const contrast = stddev.at(0, 0);
    // Fingerprints should have moderate edge density and sufficient contrast
    const hasBalancedTones = checkBalancedTones(enhanced, 0.10, 0.85);
    const pass = edgeDensity >= 0.03 && edgeDensity <= 0.4 && contrast >= 25 && hasBalancedTones;
    console.debug('Fingerprint validation:', { edgeDensity, contrast, pass });
    return pass;
  } catch (error) {
    console.error('Error validating fingerprint image:', error);
    return false;
  }
}

/**
 * Validate if image is an iris (simplified validation)
 */
async function validateIrisImage(buffer) {
  try {
    if (SKIP_VALIDATION) {
      console.warn('SKIP_BIOMETRIC_VALIDATION is set — bypassing iris validation');
      return true;
    }
    if (!hasOpenCv()) return false;
    const gray = await decodeToGray(buffer);
    const blurred = gray.medianBlur(5).gaussianBlur(new cv.Size(7, 7), 1.2);
    const equalized = blurred.equalizeHist();
    const circles = equalized.houghCircles(
      cv.HOUGH_GRADIENT,
      1,
      Math.max(10, Math.floor(equalized.rows / 8)),
      120,
      40,
      20,
      Math.floor(Math.min(equalized.rows, equalized.cols) / 2)
    );
    if (!circles || !circles.length) {
      return false;
    }
    const irisCircle = circles[0];
    const radius = irisCircle.z || irisCircle.radius || 0;
    if (radius <= 0) {
      return false;
    }
    const frameArea = equalized.rows * equalized.cols;
    const irisAreaRatio = (Math.PI * radius * radius) / frameArea;
    const pass = irisAreaRatio >= 0.015 && irisAreaRatio <= 0.35;
    console.debug('Iris validation:', { radius, irisAreaRatio, pass });
    return pass;
  } catch (error) {
    console.error('Error validating iris image:', error);
    return false;
  }
}

function checkBalancedTones(grayMat, minRatio, maxRatio) {
  const data = grayMat.getData();
  const total = data.length;
  let dark = 0;
  let light = 0;
  for (const value of data) {
    if (value < 80) dark += 1;
    if (value > 175) light += 1;
  }
  const darkRatio = dark / total;
  const lightRatio = light / total;
  return darkRatio >= minRatio && lightRatio <= maxRatio && lightRatio >= 0.05;
}

/**
 * Validate image based on biometric type
 */
async function validateBiometricImage(buffer, type) {
  try {
    switch (type) {
      case 'face':
        return await validateFaceImage(buffer);
      case 'fingerprint':
        return await validateFingerprintImage(buffer);
      case 'iris':
        return await validateIrisImage(buffer);
      default:
        return false;
    }
  } catch (error) {
    console.error('Error validating biometric image:', error);
    return false;
  }
}

/**
 * Validate if uploaded image matches the expected biometric type
 */
async function validateBiometricType(buffer, type) {
  try {
    if (SKIP_VALIDATION) return true;
    return await validateBiometricImage(buffer, type);
  } catch (error) {
    console.error('Biometric type validation error:', error);
    return false;
  }
}

/**
 * Compare two image buffers and determine if they match
 */
async function isPerceptualMatch(bufferA, bufferB, options = {}) {
  const { type } = options;

  try {
    if (!cv) {
      return {
        match: false,
        distance: Infinity,
        matches: 0,
        matchRatio: 0,
        confidence: 0,
        validationError: 'OpenCV is required for matching. Please install opencv4nodejs.'
      };
    }
    const grayA = await decodeToGray(bufferA);
    const grayB = await decodeToGray(bufferB);
    const { keypoints: kA, descriptors: dA } = computeOrbDescriptors(grayA);
    const { keypoints: kB, descriptors: dB } = computeOrbDescriptors(grayB);
    if (kA.length === 0 || kB.length === 0) {
      return { match: false, distance: Infinity, matches: 0, matchRatio: 0, confidence: 0 };
    }
    const { good, ratio, normalizedDist } = matchDescriptors(dA, dB);
    const thresholds = {
      face: { minRatio: 0.08, maxNormDist: 0.8 },
      fingerprint: { minRatio: 0.05, maxNormDist: 0.9 },
      iris: { minRatio: 0.03, maxNormDist: 0.9 }
    };
    const t = thresholds[type] || thresholds.face;
    const isMatch = ratio >= t.minRatio && normalizedDist <= t.maxNormDist;
    const confidence = Math.max(0, Math.min(1, ratio * (1 - Math.min(normalizedDist, 1))));
    return {
      match: isMatch,
      distance: isFinite(normalizedDist) ? normalizedDist : Infinity,
      matches: good.length,
      matchRatio: ratio,
      confidence: confidence
    };
  } catch (error) {
    console.error('Error in perceptual match:', error);
    return {
      match: false,
      distance: Infinity,
      matches: 0,
      matchRatio: 0,
      confidence: 0,
      error: error.message
    };
  }
}

module.exports = {
  validateFaceImage,
  validateFingerprintImage,
  validateIrisImage,
  validateBiometricImage,
  validateBiometricType,
  isPerceptualMatch,
  computeSerializedDescriptors,
  compareSerializedDescriptors
};
