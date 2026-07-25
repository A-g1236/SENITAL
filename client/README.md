# SENITAL Frontend Client Package (`/client`)

Independent Next.js client for static host providers (Vercel, Netlify, AWS S3) or containerized nginx deployment.

---

## 🛠 Local Setup & Development

### 1. Requirements
- Node.js 18+
- `npm` / `pnpm`

### 2. Environment Setup
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Set `NEXT_PUBLIC_API_URL` to point to your decoupled backend server instance (e.g., `http://localhost:8000` or `https://api.yourdomain.com`).

### 3. Run Development Server
```bash
npm install
npm run dev
# Client runs on http://localhost:3000
```

---

## 🚀 Production Build & Deployment

### Static Export / Vercel / Netlify
```bash
npm run build
```

The compiled output will be generated in `.next` or `out/`. Point your hosting provider (Vercel, Netlify, AWS S3 + CloudFront) to this directory.
