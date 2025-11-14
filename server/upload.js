const multer = require('multer');
const storage = multer.memoryStorage(); // store in memory
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      const err = new Error('Only image uploads are allowed');
      err.status = 400;
      err.code = 'INVALID_FILE_TYPE';
      err.expose = true;
      return cb(err);
    }
    cb(null, true);
  },
});

module.exports = upload;
