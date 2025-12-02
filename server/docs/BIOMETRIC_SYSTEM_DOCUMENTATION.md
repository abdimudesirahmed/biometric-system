# Biometric System - Technical Documentation

## Table of Contents
1. [System Overview](#system-overview)
2. [Architecture](#architecture)
3. [Core Functionalities](#core-functionalities)
4. [Database Schema](#database-schema)
5. [Technology Stack](#technology-stack)
6. [Biometric Processing](#biometric-processing)
7. [API Endpoints](#api-endpoints)
8. [Security Features](#security-features)

---

## System Overview

This is a **multi-modal biometric authentication system** that supports three types of biometric identification:
- **Face Recognition** 😊
- **Fingerprint Recognition** 👆
- **Iris Recognition** 👁️

The system provides three main operations:
1. **Register** - Enroll new users with biometric data
2. **Verify** - Verify a user's identity (1:1 matching)
3. **Identify** - Identify an unknown user (1:N matching)

---

## Architecture

### Frontend (React Application)
- **Location**: `client/`
- **Framework**: React 19.2.0 with React Router
- **UI Components**: Custom styled components with modern CSS
- **Camera Integration**: react-webcam for live capture
- **HTTP Client**: Axios for API communication

### Backend (Node.js/Express Server)
- **Location**: `server/`
- **Framework**: Express.js 5.1.0
- **Database**: PostgreSQL
- **Image Processing**: OpenCV (opencv4nodejs) + Sharp
- **File Upload**: Multer (memory storage)

### Database
- **Type**: PostgreSQL
- **Connection**: pg (node-postgres)
- **Storage**: Binary image data (BYTEA) + JSON descriptors

---

## Core Functionalities

### 1. REGISTER (User Enrollment)

#### Frontend Flow (`client/src/components/Register.js`)
1. User fills form:
   - Name (required)
   - Date of Birth (required)
   - Email (required)
   - Biometric Type (face/fingerprint/iris)
   - Biometric Image (upload or camera capture)

2. Image Capture Options:
   - **File Upload**: Standard file input
   - **Camera Capture**: Live webcam feed using `react-webcam`
   - Base64 to File conversion for camera captures

3. Form Submission:
   - Creates `FormData` with all fields
   - POSTs to `http://localhost:5000/api/register`
   - Displays success/error messages

#### Backend Flow (`server/routes/register.js`)

**Step 1: Validation**
```javascript
- Validates required fields (name, dob, email, type)
- Validates biometric type is one of: face, fingerprint, iris
- Ensures image file is provided
```

**Step 2: Biometric Type Validation**
```javascript
- Calls validateBiometricType(template, type)
- Face: Uses Haar Cascade to detect faces
- Fingerprint: Analyzes edge density and contrast
- Iris: Uses Hough Circle Transform to detect circular patterns
- Rejects if image doesn't match selected type
```

**Step 3: Global Uniqueness Check**
```javascript
- Fetches ALL existing templates of the same type
- Compares uploaded image with each existing template using ORB descriptors
- Uses isPerceptualMatch() with type-specific thresholds:
  * Face: maxDistance = 0.6
  * Fingerprint/Iris: maxDistance = Infinity (uses match ratio)
- Rejects if duplicate biometric found (prevents double registration)
```

**Step 4: User Management**
```javascript
- Checks if user exists by email
- If exists: Reuses user ID (prevents duplicate users)
- If not exists: Creates new user record
- Ensures user doesn't already have this biometric type
```

**Step 5: Feature Extraction & Storage**
```javascript
- Computes ORB (Oriented FAST and Rotated BRIEF) descriptors
- Serializes descriptors as JSON for fast matching
- Stores in database:
  * Raw image (BYTEA) in 'template' column
  * Serialized descriptors (JSONB) in 'model' column
```

**Step 6: Response**
```javascript
- Returns success message with userId
- Frontend clears form and shows confirmation
```

---

### 2. VERIFY (1:1 Authentication)

#### Frontend Flow (`client/src/components/Verify.js`)
1. User provides:
   - Email (to identify which user to verify)
   - Biometric Type
   - Biometric Image (upload or camera)

2. Form Submission:
   - POSTs to `http://localhost:5000/api/verify`
   - On success: Navigates to results page with user data
   - On failure: Shows error message

#### Backend Flow (`server/routes/verify.js`)

**Step 1: Validation**
```javascript
- Validates email and type
- Validates biometric type matches image content
```

**Step 2: Database Lookup**
```javascript
- Queries: SELECT template, model FROM biometric_templates 
           JOIN users WHERE email = ? AND type = ?
- Returns 404 if user or template not found
```

**Step 3: Matching Strategy (Two-Tier Approach)**
```javascript
// Tier 1: Fast Serialized Model Matching (if available)
if (storedModel exists) {
  - Compute descriptors from uploaded image
  - Compare serialized descriptors (JSON vs JSON)
  - Much faster than image-to-image comparison
}

// Tier 2: Fallback to Image Matching
if (no model OR match inconclusive) {
  - Decode both images to grayscale
  - Extract ORB descriptors from both
  - Use Brute Force Matcher with Hamming distance
  - Apply Lowe's ratio test (0.75 threshold)
}
```

**Step 4: Match Decision**
```javascript
- Face: distance <= 0.6 AND matchRatio >= threshold
- Fingerprint/Iris: matchRatio >= 0.5 AND distance <= 0.9
- Calculates confidence level:
  * High: matchRatio >= 0.7 AND distance <= 0.4
  * Medium: matchRatio >= 0.5 AND distance <= 0.5
  * Low: Otherwise
```

**Step 5: Response**
```javascript
- Success: Returns user data + match score + confidence
- Failure: Returns 404 with detailed error
```

---

### 3. IDENTIFY (1:N Recognition)

#### Frontend Flow (`client/src/components/Identify.js`)
1. User provides:
   - Biometric Type only
   - Biometric Image (upload or camera)

2. Form Submission:
   - POSTs to `http://localhost:5000/api/identify`
   - On match: Navigates to results page
   - On no match: Shows error and redirects to registration

#### Backend Flow (`server/routes/identify.js`)

**Step 1: Validation**
```javascript
- Validates type and image
- Validates biometric type matches image content
```

**Step 2: Fetch All Templates**
```javascript
- Queries: SELECT ALL templates of the specified type
- Joins with users table to get user information
```

**Step 3: Iterative Matching**
```javascript
For each template in database:
  1. Try serialized model matching (if available)
  2. Fallback to image-based matching
  3. Track best match (highest matchRatio, lowest distance)
```

**Step 4: Best Match Selection**
```javascript
- Compares all templates
- Selects best match based on:
  * Highest match ratio (primary)
  * Lowest distance (secondary)
- Logs progress for debugging
```

**Step 5: Threshold Check**
```javascript
- Face: distance <= 0.6 AND matchRatio >= 0.5
- Fingerprint/Iris: matchRatio >= 0.5 AND distance <= 0.9
- Returns best match if above threshold
- Returns "no match" if below threshold
```

**Step 6: Response**
```javascript
- Match Found: Returns user data + scores
- No Match: Returns message with best score (if any)
```

---

## Database Schema

### Table: `users`
```sql
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  dob DATE,
  email TEXT UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**Purpose**: Stores user demographic information
- One user can have multiple biometric templates (one per type)
- Email is unique to prevent duplicate accounts

---

### Table: `biometric_templates`
```sql
CREATE TABLE biometric_templates (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('face', 'fingerprint', 'iris')),
  template BYTEA NOT NULL,
  model JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, type)
);
```

**Purpose**: Stores biometric data for all three types

**Key Points**:
1. **Unified Storage**: Face, fingerprint, and iris are stored in the **SAME table structure**
2. **Type Column**: Distinguishes between biometric types ('face', 'fingerprint', 'iris')
3. **Template Column (BYTEA)**: Stores raw image as binary data
   - Same storage format for all types
   - Original image preserved for re-processing
4. **Model Column (JSONB)**: Stores pre-computed ORB descriptors
   - Serialized format: `{ rows, cols, descriptors: [[...], [...]] }`
   - Same descriptor format for all biometric types
   - Optional (can be null if computation fails)
5. **Unique Constraint**: One biometric type per user (user_id, type)

**Storage Example**:
```
User: John Doe (id=1)
├── Template 1: type='face', template=[binary image], model={rows: 500, cols: 32, descriptors: [...]}
├── Template 2: type='fingerprint', template=[binary image], model={rows: 300, cols: 32, descriptors: [...]}
└── Template 3: type='iris', template=[binary image], model={rows: 200, cols: 32, descriptors: [...]}
```

**Why Same Storage?**
- **Consistency**: Unified API and processing pipeline
- **Flexibility**: Easy to add new biometric types
- **Efficiency**: Same matching algorithm (ORB) works for all types
- **Simplicity**: Single table simplifies queries and maintenance

---

## Technology Stack

### Frontend Technologies

| Technology | Version | Purpose |
|------------|---------|---------|
| **React** | 19.2.0 | UI framework |
| **React Router** | 7.9.5 | Client-side routing |
| **Axios** | 1.13.1 | HTTP client for API calls |
| **react-webcam** | 7.2.0 | Live camera capture |
| **react-scripts** | 5.0.1 | Build tool (Create React App) |

### Backend Technologies

| Technology | Version | Purpose |
|------------|---------|---------|
| **Node.js** | - | Runtime environment |
| **Express.js** | 5.1.0 | Web framework |
| **PostgreSQL** | - | Relational database |
| **pg** | 8.16.3 | PostgreSQL client |
| **Multer** | 2.0.2 | File upload handling |
| **Sharp** | 0.33.2 | Image processing (resize, format conversion) |

### Biometric Processing Technologies

| Technology | Version | Purpose |
|------------|---------|---------|
| **opencv4nodejs** | 5.6.0 | OpenCV bindings for Node.js |
| **OpenCV** | - | Computer vision library |
| **ORB (Oriented FAST and Rotated BRIEF)** | - | Feature detection algorithm |
| **Haar Cascade** | - | Face detection classifier |
| **Hough Circle Transform** | - | Circle/iris detection |
| **Brute Force Matcher** | - | Descriptor matching algorithm |

### Development Tools


| Technology | Purpose |
|------------|---------|
| **dotenv** | Environment variable management |
| **CORS** | Cross-origin resource sharing |
| **Nodemon** | Auto-restart server in development |

---

## Biometric Processing

### Feature Extraction: ORB Descriptors

**ORB (Oriented FAST and Rotated BRIEF)** is used for all three biometric types:

1. **Image Preprocessing**:
   ```javascript
   - Convert to grayscale
   - Resize to max 800x800 (maintains aspect ratio)
   - Convert to JPEG format
   ```

2. **Keypoint Detection**:
   ```javascript
   - ORB detector finds distinctive points
   - Each keypoint has location (x, y) and orientation
   ```

3. **Descriptor Computation**:
   ```javascript
   - For each keypoint, compute 32-byte binary descriptor
   - Descriptors are rotation-invariant
   - Stored as matrix: rows = keypoints, cols = 32
   ```

4. **Serialization**:
   ```javascript
   - Converts OpenCV Mat to JSON format
   - Structure: { rows, cols, descriptors: [[...], [...]] }
   - Stored in database as JSONB
   ```

### Matching Algorithm

**Brute Force Matcher with Hamming Distance**:

1. **Descriptor Comparison**:
   ```javascript
   - Compares each descriptor from image A with all descriptors in image B
   - Uses Hamming distance (XOR + bit count)
   - Fast for binary descriptors
   ```

2. **Lowe's Ratio Test**:
   ```javascript
   - For each descriptor, finds 2 nearest neighbors
   - Accepts match if: distance1 < 0.75 * distance2
   - Filters out ambiguous matches
   ```

3. **Match Metrics**:
   ```javascript
   - matchRatio = good_matches / max(descriptors_A, descriptors_B)
   - normalizedDist = average_distance / 100
   - confidence = matchRatio * (1 - normalizedDist)
   ```

### Type-Specific Validation

#### Face Validation
```javascript
1. Load Haar Cascade classifier
2. Detect faces using detectMultiScale()
3. Check face size ratio (>= 5% of image)
4. Limit to max 2 large faces
5. Fallback: ORB keypoint count >= 40
```

#### Fingerprint Validation
```javascript
1. Convert to grayscale
2. Apply histogram equalization
3. Detect edges using Canny edge detector
4. Calculate edge density (3% - 40%)
5. Check contrast (stddev >= 25)
6. Verify balanced tones (dark/light ratio)
```

#### Iris Validation
```javascript
1. Convert to grayscale
2. Apply median blur + Gaussian blur
3. Apply histogram equalization
4. Use Hough Circle Transform
5. Check circle radius and area ratio (1.5% - 35%)
```

---

## API Endpoints

### POST `/api/register`
**Purpose**: Register a new user with biometric data

**Request**:
- Content-Type: `multipart/form-data`
- Fields:
  - `name` (string, required)
  - `dob` (date, required)
  - `email` (string, required)
  - `type` (string, required: 'face' | 'fingerprint' | 'iris')
  - `biometric` (file, required: image)

**Response** (Success):
```json
{
  "message": "User registered successfully",
  "userId": 123
}
```

**Response** (Error):
```json
{
  "error": {
    "message": "Biometric already registered",
    "details": { "userId": 45, "score": 0.3 }
  }
}
```

---

### POST `/api/verify`
**Purpose**: Verify a user's identity (1:1 matching)

**Request**:
- Content-Type: `multipart/form-data`
- Fields:
  - `email` (string, required)
  - `type` (string, required: 'face' | 'fingerprint' | 'iris')
  - `biometric` (file, required: image)

**Response** (Success):
```json
{
  "user": {
    "id": 123,
    "name": "John Doe",
    "email": "john@example.com",
    "dob": "1990-01-01"
  },
  "score": 0.45,
  "matchRatio": 0.75,
  "confidence": "high",
  "warning": null
}
```

**Response** (Error):
```json
{
  "error": {
    "message": "Biometric verification failed. No match found"
  }
}
```

---

### POST `/api/identify`
**Purpose**: Identify an unknown user (1:N matching)

**Request**:
- Content-Type: `multipart/form-data`
- Fields:
  - `type` (string, required: 'face' | 'fingerprint' | 'iris')
  - `biometric` (file, required: image)

**Response** (Match Found):
```json
{
  "matchFound": true,
  "user": {
    "id": 123,
    "name": "John Doe",
    "email": "john@example.com"
  },
  "score": 0.42,
  "matchRatio": 0.68,
  "processedTemplates": 50
}
```

**Response** (No Match):
```json
{
  "matchFound": false,
  "message": "No match found. Please register as a new user.",
  "bestScore": 0.85,
  "bestMatchRatio": 0.35,
  "processedTemplates": 50
}
```

---

## Security Features

### 1. Biometric Type Validation
- **Strict validation** ensures uploaded image matches selected type
- Prevents users from uploading wrong biometric type
- Uses computer vision algorithms to verify content

### 2. Global Uniqueness Check
- **Prevents duplicate registrations** across all users
- Compares new biometrics against entire database
- Ensures one person = one registration per type

### 3. User-Level Type Uniqueness
- **One biometric type per user** (enforced by UNIQUE constraint)
- Prevents users from registering multiple faces/fingerprints/irises

### 4. Two-Tier Matching
- **Serialized model matching** (fast, uses pre-computed descriptors)
- **Image-based matching** (fallback, more accurate)
- Optimizes for both speed and accuracy

### 5. Confidence Levels
- **High/Medium/Low confidence** scoring
- Warns users when verification confidence is low
- Helps prevent false positives

### 6. Error Handling
- Comprehensive error messages
- Proper HTTP status codes (400, 404, 409)
- Graceful fallbacks when processing fails

---

## Key Design Decisions

### Why ORB for All Types?
- **Unified Algorithm**: Same matching logic for all biometric types
- **Rotation Invariant**: Handles rotated images
- **Fast**: Binary descriptors enable fast Hamming distance
- **Robust**: Works well for faces, fingerprints, and irises

### Why Store Raw Images?
- **Re-processing**: Can recompute descriptors if algorithm improves
- **Verification**: Allows visual verification if needed
- **Backup**: Descriptors might fail, raw image is backup

### Why JSONB for Descriptors?
- **Queryable**: Can query JSON structure if needed
- **Indexable**: PostgreSQL can index JSONB columns
- **Flexible**: Easy to add metadata later
- **Fast**: Binary JSON format is efficient

### Why Same Table for All Types?
- **Simplicity**: Single API, single query pattern
- **Consistency**: Same validation and matching logic
- **Scalability**: Easy to add new biometric types
- **Maintainability**: One place to manage all biometric data

---

## Performance Considerations

### Matching Speed
- **Serialized Model Matching**: ~10-50ms per comparison
- **Image-based Matching**: ~100-300ms per comparison
- **Identify Operation**: Scales with database size (O(n))

### Optimization Strategies
1. **Pre-computed Descriptors**: Stored in `model` column for fast matching
2. **Early Termination**: Can stop after finding good match (future enhancement)
3. **Indexing**: Database indexes on (user_id, type) for fast lookups
4. **Image Resizing**: Limits image size to 800x800 for faster processing

### Scalability
- **Current**: Suitable for hundreds to thousands of users
- **Bottleneck**: Identify operation (1:N matching) scales linearly
- **Future**: Could implement:
  - Clustering/indexing for faster 1:N search
  - Distributed processing
  - GPU acceleration for OpenCV operations

---

## Conclusion

This biometric system provides a **unified, multi-modal authentication solution** that:
- Supports three biometric types with the same infrastructure
- Uses modern computer vision techniques (ORB, Haar Cascade, Hough Transform)
- Provides secure, accurate matching with confidence scoring
- Scales efficiently with pre-computed descriptors
- Maintains flexibility for future enhancements

The system demonstrates how **different biometric types can share the same storage and processing pipeline** while maintaining type-specific validation and matching thresholds.

