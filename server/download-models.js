// Script to download face-api.js models
const https = require('https');
const fs = require('fs');
const path = require('path');

const modelsPath = path.join(__dirname, 'models');
const models = [
  {
    name: 'ssd_mobilenetv1_model-weights_manifest.json',
    url: 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js-models/master/ssd_mobilenetv1/ssd_mobilenetv1_model-weights_manifest.json'
  },
  {
    name: 'ssd_mobilenetv1_model-shard1',
    url: 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js-models/master/ssd_mobilenetv1/ssd_mobilenetv1_model-shard1'
  },
  {
    name: 'face_landmark_68_model-weights_manifest.json',
    url: 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js-models/master/face_landmark_68_model/face_landmark_68_model-weights_manifest.json'
  },
  {
    name: 'face_landmark_68_model-shard1',
    url: 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js-models/master/face_landmark_68_model/face_landmark_68_model-shard1'
  },
  {
    name: 'face_recognition_model-weights_manifest.json',
    url: 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js-models/master/face_recognition_model/face_recognition_model-weights_manifest.json'
  },
  {
    name: 'face_recognition_model-shard1',
    url: 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js-models/master/face_recognition_model/face_recognition_model-shard1'
  },
  {
    name: 'face_recognition_model-shard2',
    url: 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js-models/master/face_recognition_model/face_recognition_model-shard2'
  }
];

// Create models directory if it doesn't exist
if (!fs.existsSync(modelsPath)) {
  fs.mkdirSync(modelsPath, { recursive: true });
  console.log('✓ Created models directory');
}

// Create subdirectories
const subdirs = ['ssd_mobilenetv1', 'face_landmark_68_model', 'face_recognition_model'];
subdirs.forEach(dir => {
  const dirPath = path.join(modelsPath, dir);
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
});

function downloadFile(url, filepath) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(filepath);
    https.get(url, (response) => {
      if (response.statusCode === 302 || response.statusCode === 301) {
        // Follow redirect
        return downloadFile(response.headers.location, filepath).then(resolve).catch(reject);
      }
      if (response.statusCode !== 200) {
        reject(new Error(`Failed to download ${url}: ${response.statusCode}`));
        return;
      }
      response.pipe(file);
      file.on('finish', () => {
        file.close();
        resolve();
      });
    }).on('error', (err) => {
      fs.unlink(filepath, () => {});
      reject(err);
    });
  });
}

async function downloadModels() {
  console.log('📥 Downloading face-api.js models...');
  console.log('   This may take a few minutes...');
  console.log('');

  const modelMap = {
    'ssd_mobilenetv1_model-weights_manifest.json': 'ssd_mobilenetv1',
    'ssd_mobilenetv1_model-shard1': 'ssd_mobilenetv1',
    'face_landmark_68_model-weights_manifest.json': 'face_landmark_68_model',
    'face_landmark_68_model-shard1': 'face_landmark_68_model',
    'face_recognition_model-weights_manifest.json': 'face_recognition_model',
    'face_recognition_model-shard1': 'face_recognition_model',
    'face_recognition_model-shard2': 'face_recognition_model'
  };

  for (const model of models) {
    const subdir = modelMap[model.name];
    const filepath = path.join(modelsPath, subdir, model.name);
    
    // Skip if file already exists
    if (fs.existsSync(filepath)) {
      console.log(`✓ ${model.name} already exists, skipping...`);
      continue;
    }

    try {
      console.log(`⬇️  Downloading ${model.name}...`);
      await downloadFile(model.url, filepath);
      console.log(`✓ Downloaded ${model.name}`);
    } catch (error) {
      console.error(`✗ Failed to download ${model.name}:`, error.message);
      console.error('   You can download it manually from:');
      console.error(`   ${model.url}`);
    }
  }

  console.log('');
  console.log('✅ Model download complete!');
  console.log('');
  console.log('Models are located at: ' + modelsPath);
}

downloadModels().catch(console.error);

