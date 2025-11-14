# Biometric System – Setup & Run

This project provides a full-stack biometric platform (registration, verification, identification) with support for face, fingerprint, and iris images through OpenCV.

---

## 1. Prerequisites

| Requirement | Notes |
| --- | --- |
| **Node.js** | v18+ (LTS recommended) |
| **npm** | Ships with Node; used for all scripts |
| **PostgreSQL** | Ensure server is running and reachable |
| **OpenCV** | Pre-built Windows install at `C:\opencv` (already present on this machine) |

> If OpenCV is installed elsewhere, update the environment variables (`OPENCV_DIR`, etc.) before running `npm start` in `server/`.

---

## 2. Server Setup

```powershell
cd server
npm install
```

Create `server/.env` (exists already – verify values):

```
PG_USER=postgres
PG_PASSWORD=123              # replace with your actual password
PG_HOST=localhost
PG_PORT=5432
PG_DATABASE=biometric_db
PORT=5000
```

### Configure OpenCV bindings

Point `opencv4nodejs` to the existing `C:\opencv` installation (run once whenever dependencies are reinstalled):

```powershell
cd server
setx OPENCV_DIR C:\opencv\build
setx OPENCV4NODEJS_OPENCV_DIR C:\opencv\build
setx OPENCV_INCLUDE_DIR C:\opencv\build\include
setx OPENCV_LIB_DIR C:\opencv\build\x64\vc16\lib
setx OPENCV_BIN_DIR C:\opencv\build\x64\vc16\bin
setx OPENCV4NODEJS_DISABLE_AUTOBUILD 1
$env:PATH = \"C:\opencv\build\x64\vc16\bin;\" + $env:PATH
npm run rebuild-opencv
```

> Keep the terminal open while the server runs. Closing the window stops the Node process.

---

## 3. Client Setup

```powershell
cd client
npm install
```

---

## 4. Running Everything

1. **Start PostgreSQL** (ensure database `biometric_db` exists: `CREATE DATABASE biometric_db;`).
2. **Start the backend**:
   ```powershell
   cd server
   npm start
   ```
   - Output should show `Server running on port 5000`.
   - Verify: `Invoke-WebRequest -Uri http://127.0.0.1:5000/ -UseBasicParsing`.
3. **Start the frontend** (new terminal):
   ```powershell
   cd client
   npm start
   ```
   - React dev server opens at `http://localhost:3000`.
4. Keep both terminals open to keep services alive.

---

## 5. Verification & Troubleshooting

| Check | Command | Expected Result |
| --- | --- | --- |
| Server alive | `Invoke-WebRequest http://127.0.0.1:5000/` | `200 OK` + “Biometric System Backend Running” |
| Port listener | `Test-NetConnection 127.0.0.1 -Port 5000` | `TcpTestSucceeded : True` |
| Client alive | Browser `http://localhost:3000` | React UI loads |
| OpenCV module | `node -e "const cv = require('opencv4nodejs'); console.log(cv.version);"` (run inside `server/`) | Prints OpenCV version |

If the server exits unexpectedly, re-run `npm start` in `server/` and keep that terminal open. The process stops if its window closes or if a fatal error is printed in that console.

---

## 6. Biometric Validation Notes

* Face images must contain exactly one clear face occupying ≥8% of the frame (Haar cascade check).
* Fingerprints must show ridge structures with balanced contrast.
* Iris images must contain a clear circular iris detected via Hough circles.

Upload high-quality, correctly framed images for each modality to avoid validation failures.

---

## 7. Scripts

Within `server/`:

| Script | Description |
| --- | --- |
| `npm start` | Starts the Express API on port 5000 |
| `npm run rebuild-opencv` | Rebuilds opencv4nodejs against the system OpenCV install |

Within `client/`:

| Script | Description |
| --- | --- |
| `npm start` | Starts the React dev server on port 3000 |

---

Everything is now centralized in this README so you don’t need to dig through multiple docs. Follow the steps above to install, configure, and run the complete system.*** End Patch}}

