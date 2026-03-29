# Dialex Authentication System

## Overview

Basic email/password authentication with no hashing or JWT tokens. User data is stored in MongoDB Atlas via Beanie ODM (async). The frontend persists the logged-in user in `localStorage`.

---

## Backend

### Tech Stack
- **FastAPI** (Python 3.12)
- **Motor** (async MongoDB driver)
- **Beanie** 1.30.0 (async MongoDB ODM for Pydantic v2)
- **MongoDB Atlas** (cloud-hosted)

### User Document Model

**File:** `backend/app/models/user.py`

```python
class User(Document):
    name: str
    email: Indexed(EmailStr, unique=True)
    hashed_password: str          # stored as plain text for now
    elo: int = 1200
    created_at: datetime          # auto-set via default_factory
    updated_at: datetime          # auto-set via default_factory

    class Settings:
        name = "users"            # MongoDB collection name
```

The `email` field has a unique index enforced by Beanie/MongoDB.

### Pydantic Schemas

**File:** `backend/app/schemas/user.py`

| Schema | Fields | Used By |
|--------|--------|---------|
| `UserCreate` | name, email, password | `POST /api/auth/register` |
| `UserLogin` | email, password | `POST /api/auth/login` |
| `UserResponse` | id, name, email, elo, created_at | Both endpoints (response) |
| `UserUpdate` | name?, email?, elo? | Future use |

### API Endpoints

**File:** `backend/app/api/auth.py`

#### `POST /api/auth/register`
- **Request body:** `{ "name": "...", "email": "...", "password": "..." }`
- Checks if email already exists in the `users` collection
- If duplicate: returns `400` with `"Email already registered"`
- Otherwise: inserts new `User` document, returns `UserResponse`

#### `POST /api/auth/login`
- **Request body:** `{ "email": "...", "password": "..." }`
- Looks up user by email
- Compares password as plain string (`user.hashed_password != data.password`)
- If no match: returns `401` with `"Invalid email or password"`
- On success: returns `UserResponse`

**Response shape (both endpoints):**
```json
{
  "id": "MongoDB ObjectId as string",
  "name": "User Name",
  "email": "user@example.com",
  "elo": 1200,
  "created_at": "2026-03-28T..."
}
```

### Router Registration

**File:** `backend/app/api/routes.py`

The auth router is included as:
```python
from app.api import auth
router.include_router(auth.router)
```

This mounts endpoints at `/api/auth/login` and `/api/auth/register` (the `/api` prefix comes from `main.py`, the `/auth` prefix comes from the router).

### Database Connection

**File:** `backend/app/core/database.py`

- `connect_db()` initializes Motor client + Beanie with the `User` document model
- `close_db()` closes the Motor client
- Both are called via FastAPI's `lifespan` context manager in `backend/app/main.py`

**File:** `backend/app/core/config.py`

```python
MONGODB_URL: str = "mongodb://localhost:27017"    # override in .env with Atlas URI
MONGODB_DB_NAME: str = "dialex"
```

The Atlas connection string goes in `backend/.env`:
```
MONGODB_URL=mongodb+srv://<user>:<password>@<cluster>.xxxxx.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=dialex
```

---

## Frontend

### Login Page

**File:** `frontend/app/login/page.tsx`

- Tabbed UI with **Sign In** and **Register** tabs (using shadcn `Tabs` component)
- Calls `POST /api/auth/login` or `POST /api/auth/register` via `fetch`
- On success: stores the `UserResponse` JSON in `localStorage` under the key `"user"`, then redirects to `/dashboard`
- On error: displays the `detail` message from the backend response
- Backend URL defaults to `http://localhost:8000`, overridable via `NEXT_PUBLIC_API_URL` env var

### Navigation (Auth-Aware)

**File:** `frontend/components/navigation.tsx`

- On mount, reads `localStorage.getItem("user")` and parses it
- **Logged in:** shows full nav bar with user avatar (initials), ELO badge, rank, and a dropdown with logout
- **Not logged in:** shows a minimal header with just the logo and a "Sign In" button linking to `/login`
- **Logout:** clears `localStorage.removeItem("user")` and redirects to `/login`
- **Rank is computed client-side** from ELO:

| ELO Range | Rank |
|-----------|------|
| 2200+ | Master |
| 1800-2199 | Expert |
| 1400-1799 | Advanced |
| 1000-1399 | Intermediate |
| < 1000 | Beginner |

### Reading User Data Anywhere

Any component can access the current user:
```typescript
const stored = localStorage.getItem("user")
if (stored) {
  const user = JSON.parse(stored)  // { id, name, email, elo, created_at }
}
```

---

## What's NOT Implemented Yet

- **Password hashing** — passwords are stored and compared as plain text
- **JWT/session tokens** — no token-based auth; the frontend just trusts localStorage
- **Protected routes** — no middleware blocking unauthenticated access to pages or API endpoints
- **Password reset / email verification**

---

## Key Files Summary

| File | Purpose |
|------|---------|
| `backend/app/models/user.py` | User document model (Beanie/MongoDB) |
| `backend/app/schemas/user.py` | Pydantic request/response schemas |
| `backend/app/api/auth.py` | Register + login endpoints |
| `backend/app/api/routes.py` | Router registration |
| `backend/app/core/database.py` | MongoDB connection lifecycle |
| `backend/app/core/config.py` | MONGODB_URL + MONGODB_DB_NAME settings |
| `backend/app/main.py` | FastAPI app with DB lifespan |
| `frontend/app/login/page.tsx` | Login/register page UI |
| `frontend/components/navigation.tsx` | Auth-aware navigation bar |
