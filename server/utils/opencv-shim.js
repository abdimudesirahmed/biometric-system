// Compatibility shim: prefer opencv4nodejs, fall back to opencv-for-node
let cv = null;
try {
  cv = require('opencv4nodejs');
  module.exports = cv;
} catch (err) {
  try {
    // try the alternative package
    cv = require('opencv-for-node');
    module.exports = cv;
  } catch (err2) {
    // throw a helpful error when neither binding is available
    const e = new Error('Neither opencv4nodejs nor opencv-for-node could be required.\n' +
      'Install one of them and ensure native build succeeded.\n' +
      'Original errors:\n' + (err && err.message ? err.message : err) + '\n' + (err2 && err2.message ? err2.message : err2));
    throw e;
  }
}
