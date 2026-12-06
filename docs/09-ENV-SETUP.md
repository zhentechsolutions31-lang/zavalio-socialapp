# 09 — Environment Variables & Local Setup

## 1. `.env.example` (main app — project root)

```env
# Database (MySQL 8)
DATABASE_URL="mysql://root:password@localhost:3306/social_app"

# NextAuth
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="generate-a-long-random-string"

# Socket server (client-visible URL of the socket app)
NEXT_PUBLIC_SOCKET_URL="http://localhost:4000"
SOCKET_PORT=4000
# Shared secret: Next.js API -> socket server internal emit endpoint
INTERNAL_API_SECRET="another-long-random-string"

# Uploads — UploadThing (or Cloudinary, pick ONE and remove the other)
UPLOADTHING_TOKEN="..."
# CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET

# WebRTC TURN (optional in dev — STUN works on same network)
NEXT_PUBLIC_TURN_URL=""
NEXT_PUBLIC_TURN_USERNAME=""
NEXT_PUBLIC_TURN_CREDENTIAL=""
```

The `socket-server/.env` needs: `DATABASE_URL`, `NEXTAUTH_SECRET` (JWT verify — must match), `SOCKET_PORT`, `INTERNAL_API_SECRET` (must match).

## 2. Local Setup Steps

```bash
# 1. MySQL: create the database (MySQL 8 running locally or via Docker)
docker run --name social-mysql -e MYSQL_ROOT_PASSWORD=password \
  -e MYSQL_DATABASE=social_app -p 3306:3306 -d mysql:8
# (or use an existing local MySQL and CREATE DATABASE social_app;)

# 2. Main app
npm install
cp .env.example .env        # fill in values
npx prisma migrate dev --name init
npm run dev                 # http://localhost:3000

# 3. Socket server (second terminal)
cd socket-server
npm install
cp .env.example .env        # same DATABASE_URL / NEXTAUTH_SECRET / INTERNAL_API_SECRET
npm run dev                 # http://localhost:4000
```

## 3. package.json scripts (main app)

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "prisma generate && next build",
    "start": "next start",
    "lint": "next lint",
    "db:migrate": "prisma migrate dev",
    "db:studio": "prisma studio",
    "db:seed": "prisma db seed"
  }
}
```

Socket server scripts: `"dev": "tsx watch src/index.ts"`, `"build": "tsc"`, `"start": "node dist/index.js"`.

## 4. Seed Data (recommended for testing)

Create `prisma/seed.ts` with 5 demo users (usernames: ali, sara, ahmed, fatima, bilal — password `password123` hashed), follows between them, ~10 posts with picsum image URLs, one group chat, and sample messages — so every phase can be tested immediately. Demo accounts must never be seeded in production (guard with `NODE_ENV !== 'production'`).

## 5. Dev Testing Notes

- Test chat/calls with **two different browsers** (or one normal + one incognito) using two demo accounts — same-browser tabs share cookies.
- Calls on a phone: expose dev via your LAN IP with HTTPS (e.g. `mkcert` + local HTTPS, or an `ngrok http 3000` tunnel) — `getUserMedia` will not work on plain HTTP LAN addresses.
