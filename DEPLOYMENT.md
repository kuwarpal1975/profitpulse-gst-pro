# ProfitPulse GST Pro — Deployment Guide

## Table of Contents
1. [Prerequisites](#prerequisites)
2. [Local Development Setup](#local-development)
3. [Database Setup](#database-setup)
4. [Environment Configuration](#environment-configuration)
5. [Docker Deployment](#docker-deployment)
6. [PM2 Deployment (VPS)](#pm2-deployment)
7. [Vercel Deployment](#vercel-deployment)
8. [Razorpay Setup](#razorpay-setup)
9. [Nginx Reverse Proxy](#nginx-reverse-proxy)
10. [SSL Certificate](#ssl-certificate)
11. [Monitoring & Maintenance](#monitoring)

---

## 1. Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | 20.x LTS | Runtime |
| PostgreSQL | 15+ | Database |
| npm | 10.x | Package manager |
| Docker | 24+ | Containerization (optional) |

---

## 2. Local Development Setup

```bash
# Clone the repo
git clone https://github.com/yourorg/profitpulse-gst-pro.git
cd profitpulse-gst-pro

# Install dependencies
npm install

# Copy environment file
cp .env.example .env
# → Edit .env with your values

# Generate Prisma client
npx prisma generate

# Run database migrations
npx prisma migrate dev --name init

# Seed demo data
npm run db:seed

# Start development server
npm run dev
# → Open http://localhost:3000
# → Login: admin@acmetraders.com / Demo@1234
```

---

## 3. Database Setup

### Option A — Local PostgreSQL
```bash
# macOS (Homebrew)
brew install postgresql@16
brew services start postgresql@16
createdb profitpulse_gst

# Ubuntu/Debian
sudo apt install postgresql-16
sudo -u postgres createdb profitpulse_gst
sudo -u postgres psql -c "CREATE USER ppuser WITH PASSWORD 'securepass';"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE profitpulse_gst TO ppuser;"
```

Update `.env`:
```
DATABASE_URL="postgresql://ppuser:securepass@localhost:5432/profitpulse_gst"
```

### Option B — Neon (Serverless PostgreSQL, recommended for Vercel)
1. Sign up at https://neon.tech
2. Create project → Copy connection string
3. Set `DATABASE_URL` in `.env`

### Option C — Supabase
1. Sign up at https://supabase.com
2. Project Settings → Database → Connection string (URI mode)
3. Set `DATABASE_URL` in `.env`

### Run Migrations
```bash
# Development
npx prisma migrate dev

# Production
npx prisma migrate deploy

# View data
npx prisma studio
```

---

## 4. Environment Configuration

Create `.env` from `.env.example` and fill in:

### Required Variables

```bash
# Database
DATABASE_URL="postgresql://user:pass@host:5432/profitpulse_gst"

# Auth — generate with: openssl rand -base64 64
JWT_SECRET="your-64-char-random-secret"

# App URL (no trailing slash)
NEXT_PUBLIC_APP_URL="https://yourdomain.com"

# Razorpay (see Section 8)
RAZORPAY_KEY_ID="rzp_live_xxxxxxxxxxxx"
RAZORPAY_KEY_SECRET="your_secret"
RAZORPAY_WEBHOOK_SECRET="your_webhook_secret"
```

### Generating a Secure JWT Secret
```bash
openssl rand -base64 64
# Or with Node:
node -e "console.log(require('crypto').randomBytes(64).toString('base64'))"
```

---

## 5. Docker Deployment

### Quick Start
```bash
# Copy and fill environment file
cp .env.example .env.production
nano .env.production

# Build and start all services
docker compose --env-file .env.production up -d --build

# Check logs
docker compose logs -f app

# Run migrations (first time)
docker compose exec app npx prisma migrate deploy

# Seed database
docker compose exec app npx tsx src/scripts/seed.ts

# Check health
curl http://localhost:3000/api/health
```

### Useful Docker Commands
```bash
# Stop all services
docker compose down

# Rebuild after code changes
docker compose up -d --build app

# View container status
docker compose ps

# Database backup
docker compose exec postgres pg_dump -U postgres profitpulse_gst > backup_$(date +%Y%m%d).sql

# Database restore
docker compose exec -T postgres psql -U postgres profitpulse_gst < backup.sql
```

---

## 6. PM2 Deployment (VPS/Ubuntu)

```bash
# Install PM2 globally
npm install -g pm2

# Build the application
npm run build

# Run database migrations
npx prisma migrate deploy

# Start with PM2
pm2 start npm --name "profitpulse" -- start
pm2 save
pm2 startup  # Follow the output instructions

# Monitor
pm2 status
pm2 logs profitpulse
pm2 monit
```

### PM2 Ecosystem File (ecosystem.config.js)
```javascript
module.exports = {
  apps: [{
    name: 'profitpulse-gst-pro',
    script: 'node_modules/.bin/next',
    args: 'start',
    instances: 'max',         // Use all CPU cores
    exec_mode: 'cluster',
    watch: false,
    max_memory_restart: '1G',
    env_production: {
      NODE_ENV: 'production',
      PORT: 3000,
    },
  }],
};
```

```bash
pm2 start ecosystem.config.js --env production
```

---

## 7. Vercel Deployment

```bash
# Install Vercel CLI
npm install -g vercel

# Deploy
vercel --prod

# Set environment variables (or use Vercel Dashboard)
vercel env add DATABASE_URL production
vercel env add JWT_SECRET production
vercel env add RAZORPAY_KEY_ID production
vercel env add RAZORPAY_KEY_SECRET production
vercel env add RAZORPAY_WEBHOOK_SECRET production
```

**Important for Vercel:**
- Use Neon or Supabase for PostgreSQL (Vercel has no built-in PostgreSQL)
- Set `maxDuration = 60` in API routes with heavy processing
- Add `output: 'standalone'` is NOT needed for Vercel (only for Docker)

---

## 8. Razorpay Setup

### Step 1 — Create Account
1. Sign up at https://razorpay.com
2. Complete KYC verification
3. Go to Settings → API Keys

### Step 2 — Get API Keys
- **Test mode**: Use `rzp_test_*` keys for development
- **Live mode**: Use `rzp_live_*` keys for production

### Step 3 — Configure Webhook
1. Razorpay Dashboard → Settings → Webhooks → Add New Webhook
2. URL: `https://yourdomain.com/api/billing/webhook`
3. Events to enable:
   - `payment.captured`
   - `payment.failed`
   - `subscription.cancelled`
4. Copy the webhook secret to `RAZORPAY_WEBHOOK_SECRET`

### Step 4 — Create Subscription Plans (Optional)
```bash
# Using Razorpay API to create plans
curl -u YOUR_KEY_ID:YOUR_SECRET \
  -X POST https://api.razorpay.com/v1/plans \
  -H "Content-Type: application/json" \
  -d '{
    "period": "monthly",
    "interval": 1,
    "item": {
      "name": "Starter Plan",
      "amount": 99900,
      "currency": "INR",
      "description": "ProfitPulse GST Pro Starter"
    }
  }'
```

---

## 9. Nginx Reverse Proxy

```nginx
# /etc/nginx/sites-available/profitpulse
server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name yourdomain.com www.yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' https://checkout.razorpay.com; connect-src 'self' https://api.razorpay.com;" always;

    # File upload size (for Excel files)
    client_max_body_size 20M;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 120s;  # Allow time for reconciliation
    }
}
```

```bash
# Enable site and reload
sudo ln -s /etc/nginx/sites-available/profitpulse /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

## 10. SSL Certificate (Let's Encrypt)

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com
# Auto-renewal is handled by certbot systemd timer
sudo certbot renew --dry-run
```

---

## 11. Monitoring & Maintenance

### Database Backups (Cron)
```bash
# Add to crontab: crontab -e
# Daily backup at 2 AM
0 2 * * * pg_dump $DATABASE_URL | gzip > /backups/profitpulse_$(date +\%Y\%m\%d).sql.gz

# Keep only last 30 days
0 3 * * * find /backups -name "profitpulse_*.sql.gz" -mtime +30 -delete
```

### Health Monitoring
```bash
# Simple uptime check (add to cron every 5 min)
*/5 * * * * curl -f https://yourdomain.com/api/health || \
  echo "ProfitPulse DOWN" | mail -s "Alert" admin@yourdomain.com
```

### Updating the App
```bash
# Pull latest code
git pull origin main

# Install new dependencies
npm ci

# Run any new migrations
npx prisma migrate deploy

# Rebuild
npm run build

# Restart (PM2)
pm2 restart profitpulse

# Or Docker
docker compose up -d --build app
```

---

## Architecture Overview

```
                    ┌──────────────────────────────────┐
                    │         Nginx (Port 443)          │
                    │    SSL Termination + Proxy        │
                    └────────────┬─────────────────────┘
                                 │
                    ┌────────────▼─────────────────────┐
                    │      Next.js 15 App (Port 3000)  │
                    │                                   │
                    │  ┌─────────┐  ┌───────────────┐  │
                    │  │  Pages  │  │  API Routes   │  │
                    │  │  (RSC)  │  │  /api/*       │  │
                    │  └─────────┘  └───────┬───────┘  │
                    │                       │           │
                    │  ┌────────────────────▼────────┐  │
                    │  │     Service Layer           │  │
                    │  │  Auth │ GST Engine │ Billing │  │
                    │  └────────────────────┬────────┘  │
                    └───────────────────────┼───────────┘
                                            │
                    ┌───────────────────────▼───────────┐
                    │         Prisma ORM                │
                    └───────────────────────┬───────────┘
                                            │
                    ┌───────────────────────▼───────────┐
                    │      PostgreSQL 16                 │
                    │  Users │ Reconciliations │ Invoices│
                    └───────────────────────────────────┘

External Services:
  Razorpay API ─── Payment processing
```

---

## Security Checklist

- [ ] Change all default passwords in `.env`
- [ ] Use a strong `JWT_SECRET` (64+ chars)
- [ ] Enable PostgreSQL SSL in production
- [ ] Set `NODE_ENV=production`
- [ ] Configure CORS for your domain
- [ ] Enable Razorpay webhook signature verification
- [ ] Set up database backups
- [ ] Use HTTPS only (redirect HTTP → HTTPS)
- [ ] Review Nginx security headers
- [ ] Keep dependencies updated (`npm audit`)

---

## Support

- **Docs**: https://docs.profitpulse.in
- **Email**: support@profitpulse.in
- **Issues**: https://github.com/yourorg/profitpulse-gst-pro/issues
