# Quick Reference Card - Biometric System

## 🎯 Core Operations

| Operation | Purpose | Input | Output |
|-----------|---------|-------|--------|
| **Register** | Enroll new user | Name, DOB, Email, Type, Image | User ID |
| **Verify** | 1:1 Authentication | Email, Type, Image | User data + Confidence |
| **Identify** | 1:N Recognition | Type, Image | Best match or "No match" |

---

## 🗄️ Database Storage

### Tables:
1. **`users`**: Name, DOB, Email
2. **`biometric_templates`**: Stores ALL types (face, fingerprint, iris)

### Key Point:
✅ **All three types stored in SAME table** - only `type` column differs!

### Columns:
- `type`: 'face' | 'fingerprint' | 'iris'
- `template`: Raw image (BYTEA)
- `model`: ORB descriptors (JSONB)

---

## 🔧 Technology Stack

### Frontend:
- React 19.2.0
- React Router
- Axios
- react-webcam

### Backend:
- Node.js + Express.js
- PostgreSQL
- OpenCV (opencv4nodejs)
- ORB Algorithm

---

## 🔍 Matching Algorithm

**ORB (Oriented FAST and Rotated BRIEF)**
- Extracts 32-byte binary descriptors
- Uses Brute Force Matcher
- Hamming distance comparison
- Lowe's ratio test (0.75)

**Thresholds**:
- Face: distance ≤ 0.6
- Fingerprint/Iris: matchRatio ≥ 0.5

---

## 📊 Register Flow

1. User fills form + uploads image
2. **Type validation** (Haar Cascade / Edge detection / Hough Circles)
3. **Uniqueness check** (compare with all existing templates)
4. Create/find user by email
5. Compute ORB descriptors
6. Store: raw image + descriptors

---

## ✅ Verify Flow (1:1)

1. User provides email + type + image
2. Lookup user's template from database
3. **Two-tier matching**:
   - Fast: Serialized descriptors (if available)
   - Fallback: Image-based ORB matching
4. Calculate confidence (High/Medium/Low)
5. Return match result

---

## 🔎 Identify Flow (1:N)

1. User provides type + image
2. Fetch ALL templates of that type
3. Compare against each template
4. Track best match (highest ratio, lowest distance)
5. Check if above threshold
6. Return best match or "no match"

---

## 🛡️ Security Features

1. ✅ Biometric type validation
2. ✅ Global uniqueness check (no duplicates)
3. ✅ User-level type uniqueness
4. ✅ Two-tier matching
5. ✅ Confidence scoring
6. ✅ Comprehensive error handling

---

## 📈 Key Numbers

- **3** Biometric types
- **3** Core operations
- **2** Database tables
- **32** bytes per ORB descriptor
- **0.6** Face matching threshold
- **0.5** Minimum match ratio
- **800x800** Max image size

---

## 💡 Key Design Decisions

1. **Unified Storage**: Same table for all types
2. **ORB for All**: Same algorithm works for all types
3. **Dual Storage**: Raw image + descriptors
4. **Two-Tier Matching**: Fast + accurate
5. **Type Validation**: Ensures correct biometric type

---

## 🎤 Presentation Talking Points

### Emphasize:
- ✅ Unified storage for all types
- ✅ Same ORB algorithm for all
- ✅ Security features
- ✅ Two-tier matching optimization
- ✅ Production-ready error handling

### Technical Highlights:
- ORB descriptors (32 bytes, rotation-invariant)
- Pre-computed descriptors for speed
- Type-specific validation
- Confidence scoring

---

## ❓ Common Questions

**Q: Why ORB instead of deep learning?**
A: Lightweight, fast, works for all types, no GPU needed

**Q: How accurate?**
A: Depends on image quality. Face: 0.6 threshold, confidence scoring indicates quality

**Q: Can it be fooled?**
A: Currently validates content but not liveness. Future: 3D detection

**Q: How does it scale?**
A: Current: hundreds to thousands. Future: clustering/indexing needed for millions

---

## 📝 Code Locations

- Frontend Register: `client/src/components/Register.js`
- Frontend Verify: `client/src/components/Verify.js`
- Frontend Identify: `client/src/components/Identify.js`
- Backend Register: `server/routes/register.js`
- Backend Verify: `server/routes/verify.js`
- Backend Identify: `server/routes/identify.js`
- Matching Logic: `server/utils/matcher.js`
- Database Schema: `server/init.js`

---

## 🚀 Demo Checklist

- [ ] Show registration form
- [ ] Demonstrate camera capture
- [ ] Show verification process
- [ ] Demonstrate identification
- [ ] Show database structure
- [ ] Explain ORB descriptors
- [ ] Show confidence scoring

---

**Remember**: The key differentiator is that **all three biometric types use the same storage and processing infrastructure**, with only validation and thresholds differing!

