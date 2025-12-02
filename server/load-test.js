// Simple load-test runner using autocannon
// Usage: node load-test.js [url] (defaults to http://localhost:5000/api/announcements)
// Controls via env: AC_CONNS (connections), AC_DUR (seconds), AC_WORKERS
const autocannon = require('autocannon');

const target = process.argv[2] || process.env.AC_URL || 'http://localhost:5000/api/announcements';
const connections = Number(process.env.AC_CONNS) || 1000;
const duration = Number(process.env.AC_DUR) || 10; // seconds
const workers = Number(process.env.AC_WORKERS) || 1;

console.log(`Running load test against ${target} — connections=${connections}, duration=${duration}s, workers=${workers}`);

const run = async () => {
  try {
    const result = await autocannon({
      url: target,
      connections,
      duration,
      workers,
    });
    console.log('Load test completed');
    console.log(result);
  } catch (err) {
    console.error('Load test failed', err);
    process.exit(1);
  }
};

run();
