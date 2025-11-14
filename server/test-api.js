const fetch = require('node-fetch');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

const base = 'http://localhost:5000';
let facePath = path.resolve(__dirname, '..', 'face.jfif');
// If sample face image doesn't exist locally, download a known test image (Lena)
if (!fs.existsSync(facePath)) {
  const tmpPath = path.resolve(__dirname, '..', 'tmp-face.jpg');
  console.log('Sample face image not found at', facePath, '\nDownloading test image to', tmpPath);
  const url = 'https://raw.githubusercontent.com/ageitgey/face_recognition/master/examples/obama.jpg';
  const https = require('https');
  const file = fs.createWriteStream(tmpPath);
  https.get(url, (response) => {
    response.pipe(file);
    file.on('finish', () => {
      file.close();
      console.log('Downloaded test image');
    });
  }).on('error', (err) => {
    console.error('Failed to download test image:', err.message);
  });
  // Use the downloaded file path
  facePath = tmpPath;
}
async function postForm(url, form) {
  const res = await fetch(url, { method: 'POST', body: form });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { json = text; }
  return { status: res.status, body: json };
}

(async () => {
  try {
    console.log('Registering test user...');
    const form = new FormData();
    form.append('name', 'Test User');
    form.append('dob', '1990-01-01');
    form.append('email', 'test@example.com');
    form.append('type', 'face');
    form.append('biometric', fs.createReadStream(facePath));

    const reg = await postForm(base + '/api/register', form);
    console.log('REGISTER status:', reg.status);
    console.log('REGISTER body:', reg.body);

    if (reg.status !== 200) {
      console.error('Register failed, aborting further tests');
      process.exit(1);
    }

    const userEmail = 'test@example.com';

    console.log('\nVerifying the same image for email:', userEmail);
    const form2 = new FormData();
    form2.append('email', userEmail);
    form2.append('type', 'face');
    form2.append('biometric', fs.createReadStream(facePath));

    const ver = await postForm(base + '/api/verify', form2);
    console.log('VERIFY status:', ver.status);
    console.log('VERIFY body:', ver.body);

    console.log('\nIdentifying using the same image (no userId)');
    const form3 = new FormData();
    form3.append('type', 'face');
    form3.append('biometric', fs.createReadStream(facePath));

    const idt = await postForm(base + '/api/identify', form3);
    console.log('IDENTIFY status:', idt.status);
    console.log('IDENTIFY body:', idt.body);

    process.exit(0);
  } catch (err) {
    console.error('Test script error:', err);
    process.exit(2);
  }
})();
