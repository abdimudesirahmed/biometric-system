# How Data is Stored in the Database

## Quick Answer: Are Face, Fingerprint, and Iris Stored the Same Way?

**YES!** All three biometric types are stored in the **SAME table** (`biometric_templates`) using the **SAME structure**. The only difference is the `type` column that indicates which biometric type it is.

---

## Database Schema

### Table 1: `users`
Stores user demographic information.

```sql
CREATE TABLE users (
  id SERIAL PRIMARY KEY,           -- Auto-incrementing ID
  name TEXT NOT NULL,               -- User's full name
  dob DATE,                         -- Date of birth
  email TEXT UNIQUE,                -- Unique email address
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**Example Data**:
```
id | name      | dob        | email              | created_at
---|-----------|------------|--------------------|-------------------
1  | John Doe  | 1990-01-15 | john@example.com   | 2024-01-10 10:30:00
2  | Jane Smith| 1985-05-20 | jane@example.com   | 2024-01-11 14:20:00
```

---

### Table 2: `biometric_templates`
Stores ALL biometric data (face, fingerprint, iris) in the SAME table.

```sql
CREATE TABLE biometric_templates (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('face', 'fingerprint', 'iris')),
  template BYTEA NOT NULL,         -- Raw image as binary data
  model JSONB,                      -- Pre-computed ORB descriptors
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, type)             -- One type per user
);
```

**Key Columns Explained**:

1. **`type`**: 
   - Values: `'face'`, `'fingerprint'`, or `'iris'`
   - This is how we distinguish between the three types
   - All stored in the same table!

2. **`template` (BYTEA)**:
   - Binary Large Object (BYTEA) column
   - Stores the **raw image file** as binary data
   - Same format for all three types (JPEG/PNG image bytes)
   - Example: `[255, 216, 255, 224, 0, 16, 74, 70, 73, 70, ...]` (JPEG bytes)

3. **`model` (JSONB)**:
   - JSON Binary column (PostgreSQL's JSON type)
   - Stores **pre-computed ORB descriptors** for fast matching
   - Structure: `{ rows: number, cols: number, descriptors: [[...], [...]] }`
   - Optional (can be NULL if computation fails)
   - Same format for all three types!

---

## Example: How Data Looks in Database

### Scenario: User "John Doe" registers all three biometric types

**Users Table**:
```
id | name     | email              | dob
---|----------|--------------------|------------
1  | John Doe | john@example.com   | 1990-01-15
```

**Biometric Templates Table**:
```
id | user_id | type         | template (BYTEA)        | model (JSONB)                    | created_at
---|--------|--------------|-------------------------|----------------------------------|-------------------
1  | 1      | face         | [binary image data...]   | {rows: 500, cols: 32, ...}       | 2024-01-10 10:35:00
2  | 1      | fingerprint  | [binary image data...]   | {rows: 300, cols: 32, ...}       | 2024-01-10 10:36:00
3  | 1      | iris         | [binary image data...]   | {rows: 200, cols: 32, ...}      | 2024-01-10 10:37:00
```

**Notice**:
- All three types in the **same table**
- Same column structure
- Only `type` column differs
- `template` stores raw image (same format for all)
- `model` stores descriptors (same JSON structure for all)

---

## Visual Representation

```
┌─────────────────────────────────────────────────────────┐
│           biometric_templates Table                      │
├──────┬──────────┬──────────────┬────────────┬──────────┤
│  id  │ user_id  │     type     │  template  │  model   │
├──────┼──────────┼──────────────┼────────────┼──────────┤
│  1   │    1     │   "face"     │  [bytes]   │ {JSON}   │  ← Face image
│  2   │    1     │ "fingerprint"│  [bytes]   │ {JSON}   │  ← Fingerprint image
│  3   │    1     │   "iris"     │  [bytes]   │ {JSON}   │  ← Iris image
│  4   │    2     │   "face"     │  [bytes]   │ {JSON}   │  ← Another user's face
└──────┴──────────┴──────────────┴────────────┴──────────┘
```

---

## Storage Details

### 1. Raw Image Storage (`template` column)

**Format**: Binary data (BYTEA)
- Face image: JPEG/PNG bytes
- Fingerprint image: JPEG/PNG bytes  
- Iris image: JPEG/PNG bytes

**All stored the same way!** Just binary image data.

**Example** (simplified):
```
Face:        [255, 216, 255, 224, ...]  ← JPEG header + image data
Fingerprint: [255, 216, 255, 224, ...]  ← JPEG header + image data
Iris:        [255, 216, 255, 224, ...]  ← JPEG header + image data
```

**Size**: Typically 50KB - 500KB per image (depends on resolution)

---

### 2. Descriptor Storage (`model` column)

**Format**: JSONB (JSON Binary)

**Structure** (same for all types):
```json
{
  "rows": 500,           // Number of keypoints detected
  "cols": 32,            // Descriptor size (always 32 for ORB)
  "descriptors": [       // Array of descriptor arrays
    [123, 45, 67, ...],  // Descriptor 1 (32 bytes)
    [234, 56, 78, ...],  // Descriptor 2 (32 bytes)
    [345, 67, 89, ...],  // Descriptor 3 (32 bytes)
    ...
  ]
}
```

**Why Same Format?**
- ORB algorithm produces the same descriptor structure regardless of biometric type
- 32-byte binary descriptors for each keypoint
- Only the number of keypoints (rows) differs

**Size**: Typically 10KB - 50KB (much smaller than raw images)

---

## Why Store Both Raw Image AND Descriptors?

### Raw Image (`template`):
✅ **Re-processing**: Can recompute descriptors if algorithm improves
✅ **Verification**: Allows visual verification if needed
✅ **Backup**: Descriptors might fail, raw image is backup
✅ **Compliance**: Some regulations require storing original data

### Descriptors (`model`):
✅ **Speed**: Pre-computed descriptors enable fast matching
✅ **Efficiency**: Much smaller than raw images
✅ **Optimization**: Avoids re-computing features on every match

---

## Query Examples

### Get all biometrics for a user:
```sql
SELECT type, created_at 
FROM biometric_templates 
WHERE user_id = 1;
```

**Result**:
```
type         | created_at
-------------|-------------------
face         | 2024-01-10 10:35:00
fingerprint  | 2024-01-10 10:36:00
iris         | 2024-01-10 10:37:00
```

### Get all face templates (for identification):
```sql
SELECT t.*, u.name, u.email
FROM biometric_templates t
JOIN users u ON t.user_id = u.id
WHERE t.type = 'face';
```

### Get specific user's face template (for verification):
```sql
SELECT t.template, t.model
FROM biometric_templates t
JOIN users u ON t.user_id = u.id
WHERE u.email = 'john@example.com' AND t.type = 'face';
```

---

## Key Points Summary

### ✅ Same Storage for All Types:
1. **Same Table**: `biometric_templates` stores all three types
2. **Same Columns**: `template` (BYTEA) and `model` (JSONB) for all
3. **Same Format**: Raw images stored as binary, descriptors as JSON
4. **Only Difference**: `type` column value ('face', 'fingerprint', 'iris')

### ✅ Benefits of Unified Storage:
- **Consistency**: Same API, same queries, same processing
- **Flexibility**: Easy to add new biometric types
- **Simplicity**: One table to manage, one query pattern
- **Efficiency**: Same matching algorithm works for all

### ✅ What Makes Each Type Unique:
- **Validation**: Different validation rules (Haar Cascade for face, etc.)
- **Matching Thresholds**: Different distance thresholds
- **Image Content**: Different visual features
- **But Storage**: Exactly the same!

---

## Comparison: Unified vs Separate Tables

### ❌ Alternative (Separate Tables):
```sql
CREATE TABLE face_templates (...);
CREATE TABLE fingerprint_templates (...);
CREATE TABLE iris_templates (...);
```

**Problems**:
- Duplicate code for each type
- Different APIs for each type
- Harder to maintain
- Can't easily query across types

### ✅ Our Approach (Unified Table):
```sql
CREATE TABLE biometric_templates (
  type TEXT CHECK (type IN ('face', 'fingerprint', 'iris')),
  ...
);
```

**Benefits**:
- Single codebase
- Unified API
- Easy to add new types
- Simple queries

---

## Technical Details

### BYTEA (Binary Data)
- PostgreSQL's binary data type
- Stores raw bytes (image file contents)
- No encoding/decoding needed
- Efficient for binary data

### JSONB (JSON Binary)
- PostgreSQL's binary JSON format
- Indexable and queryable
- Efficient storage
- Fast to parse

### ORB Descriptors
- 32-byte binary descriptors
- Same structure for all biometric types
- Rotation-invariant
- Fast to compare (Hamming distance)

---

## Conclusion

**Face, fingerprint, and iris are stored in EXACTLY the same way:**
- Same table (`biometric_templates`)
- Same columns (`template` as BYTEA, `model` as JSONB)
- Same data formats
- Only the `type` column distinguishes them

This unified approach makes the system:
- **Flexible**: Easy to add new biometric types
- **Maintainable**: Single codebase for all types
- **Efficient**: Same matching algorithm works for all
- **Scalable**: Simple to query and manage

The "magic" is in the **processing**, not the storage. Different validation and matching thresholds handle the differences between biometric types, but the storage remains unified.

