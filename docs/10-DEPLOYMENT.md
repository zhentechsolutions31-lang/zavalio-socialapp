# 10 — Deployment Guide

## Recommended topology (v1)

| Piece | Where | Notes |
|---|---|---|
| Next.js app | VPS (PM2/Docker) **or** Vercel | If Vercel: socket server MUST be separate (it is, by design) |
| Socket.IO server | VPS / Railway / Render (long-lived process) | Needs WSS; scale = 1 instance for v1 |
| MySQL 8 | Same VPS (Docker), PlanetScale, or Railway | Backups on |
| Media | UploadThing / Cloudinary | No local disk storage |
| TURN | coturn on the VPS (or Metered/Twilio TURN) | Strongly recommended for real-world calls |
| Reverse proxy | Nginx or Caddy | HTTPS via Let's Encrypt for app + socket domains |

Suggested domains: `app.yourdomain.com` (Next.js), `socket.yourdomain.com` (Socket.IO, WSS).

## Environment in production

- `NEXTAUTH_URL=https://app.yourdomain.com`
- `NEXT_PUBLIC_SOCKET_URL=https://socket.yourdomain.com`
- Strong unique `NEXTAUTH_SECRET` and `INTERNAL_API_SECRET` (different from dev).
- `DATABASE_URL` pointing at the production MySQL with a dedicated app user (not root).
- TURN credentials set (see below).

## coturn (TURN server) quick setup

```bash
# On the VPS (Ubuntu)
sudo apt install coturn
# /etc/turnserver.conf (essentials):
#   listening-port=3478
#   realm=yourdomain.com
#   server-name=yourdomain.com
#   lt-cred-mech
#   user=socialapp:<STRONG_PASSWORD>
#   external-ip=<VPS_PUBLIC_IP>
sudo systemctl enable --now coturn
```
Open firewall ports: 3478 (UDP+TCP) and the relay range (default 49152–65535 UDP). Then set `NEXT_PUBLIC_TURN_URL=turn:yourdomain.com:3478` + username/credential in the app env.

## Deploy steps (VPS, PM2)

```bash
# App
npm ci && npx prisma migrate deploy && npm run build
pm2 start npm --name social-app -- start        # port 3000

# Socket server
cd socket-server && npm ci && npm run build
pm2 start npm --name social-socket -- start     # port 4000
pm2 save
```

Nginx: proxy `app.` → 127.0.0.1:3000; proxy `socket.` → 127.0.0.1:4000 with `Upgrade`/`Connection` headers for WebSocket. Caddy handles both automatically with `reverse_proxy`.

## Production checklist

- [ ] HTTPS everywhere (app, socket WSS, TURN over TLS optional)
- [ ] `prisma migrate deploy` runs in the deploy pipeline
- [ ] Rate limiting on `/api/auth/*` enabled; socket message rate limit on
- [ ] Upload size/type validation verified server-side
- [ ] MySQL automated daily backups
- [ ] Error logging (console → PM2 logs is fine for v1; Sentry optional)
- [ ] Seed script disabled in production
- [ ] Test full flow on production URLs: signup → post → chat (2 devices) → audio call → video call
- [ ] Custom 404/error pages render

## Scaling later (not v1)

- Add `@socket.io/redis-adapter` + Redis pub/sub → run multiple socket instances behind the proxy with sticky sessions off (adapter handles rooms).
- Move feed to fan-out-on-write or add caching if feed latency grows.
- Split media thumbnails via the upload provider's transformations.
