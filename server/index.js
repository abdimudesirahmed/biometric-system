const express = require('express');
const cors = require('cors');
require('dotenv').config();

const registerRoute = require('./routes/register');
const verifyRoute = require('./routes/verify');
const identifyRoute = require('./routes/identify');
const checkinRoute = require('./routes/checkin');
const adminRoute = require('./routes/admin');
const adminAuthRoute = require('./routes/adminAuth');
const userAssetsRoute = require('./routes/userAssets');
const publicRoute = require('./routes/public');
const { notFound, errorHandler } = require('./middleware/error');
const { ensureDatabase } = require('./ensure-db');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/register', registerRoute);
app.use('/api/verify', verifyRoute);
app.use('/api/identify', identifyRoute);
app.use('/api/checkin', checkinRoute);
app.use('/api/admin/auth', adminAuthRoute);
app.use('/api/admin', adminRoute);
app.use('/api/assets', userAssetsRoute);
app.use('/api', publicRoute);

app.get('/', (req, res) => res.send('Biometric System Backend Running'));

// 404 and error handling
app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

(async () => {
  try {
    // Ensure target Postgres database exists (best-effort)
    await ensureDatabase();
    // Now initialize schema and start server
    const { init } = require('./init');
    await init();
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  } catch (e) {
    console.error('Failed to initialize database', e);
    process.exit(1);
  }
})();
