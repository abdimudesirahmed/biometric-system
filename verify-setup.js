#!/usr/bin/env node
/**
 * Verification script for Biometric System
 * Checks if all dependencies and configurations are in place
 */

const fs = require('fs');
const path = require('path');
const { ensureOpenCvEnv, DEFAULT_OPENCV_ROOT } = require('./server/opencv-env');

const CASCADE_FILE = 'haarcascade_frontalface_default.xml';

console.log('🔍 Biometric System - Setup Verification\n');
console.log('='.repeat(50));

let allGood = true;

// Check 1: Server package.json
console.log('\n1. Checking server package.json...');
const serverPackagePath = path.join(__dirname, 'server', 'package.json');
if (fs.existsSync(serverPackagePath)) {
  const serverPackage = JSON.parse(fs.readFileSync(serverPackagePath, 'utf8'));
  const deps = serverPackage.dependencies || {};
  
  // OpenCV-based pipeline (all modalities handled by OpenCV)
  const requiredDeps = ['express', 'cors', 'dotenv', 'multer', 'pg', 'opencv4nodejs', 'sharp'];
  const missingDeps = requiredDeps.filter(dep => !deps[dep]);
  
  if (missingDeps.length > 0) {
    console.log('   ❌ Missing dependencies:', missingDeps.join(', '));
    allGood = false;
  } else {
    console.log('   ✅ All required dependencies in package.json');
  }
} else {
  console.log('   ❌ server/package.json not found');
  allGood = false;
}

// Check 2: OpenCV (opencv4nodejs) installation
console.log('\n2. Checking OpenCV (opencv4nodejs) installation...');
const opencvPath = path.join(__dirname, 'server', 'node_modules', 'opencv4nodejs');

let cvLoaded = false;
if (fs.existsSync(opencvPath)) {
  console.log('   ✅ opencv4nodejs node_modules directory exists');
  const envResult = ensureOpenCvEnv();
  if (!envResult.success) {
    console.log('   ⚠️  Configure OPENCV_DIR/OPENCV_ROOT to point at your OpenCV installation');
    console.log('     Details:', envResult.message);
    allGood = false;
  }
  const nativeModulePath = path.join(opencvPath, 'build', 'Release', 'opencv4nodejs.node');
  if (!fs.existsSync(nativeModulePath)) {
    console.log('   ❌ Native module missing:', nativeModulePath);
    console.log('   💡 Run: cd server && npm run rebuild-opencv');
    allGood = false;
  } else {
    try {
      // eslint-disable-next-line global-require, import/no-dynamic-require
      const cv = require(opencvPath);
      cvLoaded = true;
      console.log('   ✅ OpenCV can be loaded via opencv4nodejs');
      console.log('   📦 OpenCV version:', cv.version || 'Unknown');
    } catch (e) {
      console.log('   ⚠️  opencv4nodejs exists but OpenCV failed to load');
      console.log('   💡 Ensure env vars point to your OpenCV install (default C:\\opencv) before running npm start.');
      console.log('     Error:', e.message);
      allGood = false;
    }
  }
} else {
  console.log('   ❌ opencv4nodejs not installed');
  console.log('   💡 Run: cd server && npm install');
  console.log('   💡 If build issues occur, configure OpenCV at C:\\opencv and rerun npm install.');
  allGood = false;
}

if (cvLoaded) {
  const cascadesDir = path.join(__dirname, 'server', 'models');
  const localCascade = path.join(cascadesDir, CASCADE_FILE);
  if (fs.existsSync(localCascade)) {
    console.log('   ✅ Haar cascade available for face validation');
  } else {
    const sourceCascade = process.env.OPENCV_DIR
      ? path.resolve(process.env.OPENCV_DIR, '..', 'etc', 'haarcascades', CASCADE_FILE)
      : path.join(DEFAULT_OPENCV_ROOT, 'build', 'etc', 'haarcascades', CASCADE_FILE);
    if (fs.existsSync(sourceCascade)) {
      fs.mkdirSync(cascadesDir, { recursive: true });
      fs.copyFileSync(sourceCascade, localCascade);
      console.log('   ✅ Haar cascade copied to server/models');
    } else {
      console.log('   ⚠️  Haar cascade not found at', sourceCascade);
      allGood = false;
    }
  }
}

// Check 3: .env file
console.log('\n3. Checking .env file...');
const envPath = path.join(__dirname, 'server', '.env');
if (fs.existsSync(envPath)) {
  console.log('   ✅ .env file exists');
  const envContent = fs.readFileSync(envPath, 'utf8');
  const requiredVars = ['PG_USER', 'PG_HOST', 'PG_DATABASE', 'PG_PASSWORD', 'PG_PORT'];
  const missingVars = requiredVars.filter(v => !envContent.includes(`${v}=`));
  
  if (missingVars.length > 0) {
    console.log('   ⚠️  Missing environment variables:', missingVars.join(', '));
    allGood = false;
  } else {
    console.log('   ✅ All required environment variables present');
  }
} else {
  console.log('   ❌ .env file not found');
  console.log('   💡 Create server/.env with database credentials');
  allGood = false;
}

// Check 5: Client package.json
console.log('\n5. Checking client package.json...');
const clientPackagePath = path.join(__dirname, 'client', 'package.json');
if (fs.existsSync(clientPackagePath)) {
  const clientPackage = JSON.parse(fs.readFileSync(clientPackagePath, 'utf8'));
  const deps = clientPackage.dependencies || {};
  
  const requiredDeps = ['react', 'react-dom', 'react-router-dom', 'axios', 'react-webcam'];
  const missingDeps = requiredDeps.filter(dep => !deps[dep]);
  
  if (missingDeps.length > 0) {
    console.log('   ❌ Missing dependencies:', missingDeps.join(', '));
    allGood = false;
  } else {
    console.log('   ✅ All required dependencies in package.json');
  }
} else {
  console.log('   ❌ client/package.json not found');
  allGood = false;
}

// Check 6: Client node_modules
console.log('\n6. Checking client node_modules...');
const clientNodeModules = path.join(__dirname, 'client', 'node_modules');
if (fs.existsSync(clientNodeModules)) {
  console.log('   ✅ Client node_modules directory exists');
} else {
  console.log('   ⚠️  Client node_modules not found');
  console.log('   💡 Run: cd client && npm install');
  allGood = false;
}

// Check 7: Server routes
console.log('\n7. Checking server routes...');
const routes = ['register.js', 'verify.js', 'identify.js'];
const routesDir = path.join(__dirname, 'server', 'routes');
routes.forEach(route => {
  const routePath = path.join(routesDir, route);
  if (fs.existsSync(routePath)) {
    console.log(`   ✅ ${route} exists`);
  } else {
    console.log(`   ❌ ${route} not found`);
    allGood = false;
  }
});

// Check 8: Client components
console.log('\n8. Checking client components...');
const components = ['Register.js', 'Verify.js', 'Identify.js', 'Navigation.js'];
const componentsDir = path.join(__dirname, 'client', 'src', 'components');
components.forEach(component => {
  const componentPath = path.join(componentsDir, component);
  if (fs.existsSync(componentPath)) {
    console.log(`   ✅ ${component} exists`);
  } else {
    console.log(`   ❌ ${component} not found`);
    allGood = false;
  }
});

// Summary
console.log('\n' + '='.repeat(50));
if (allGood) {
  console.log('\n✅ All checks passed! System is ready to run.');
  console.log('\nNext steps:');
  console.log('1. Start server: cd server && npm start');
  console.log('2. Start client: cd client && npm start');
  console.log('   (Ensure OpenCV env vars are set if not using the default C:\\opencv)');
} else {
  console.log('\n⚠️  Some issues found. Please fix them before running the system.');
  console.log('\nSee README.md for detailed instructions.');
}
console.log('='.repeat(50) + '\n');

process.exit(allGood ? 0 : 1);





