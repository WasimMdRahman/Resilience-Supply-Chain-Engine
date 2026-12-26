# Deploying Resilience OS Live (Free Tier: PostgreSQL + Render + Cloudflare Pages)

Follow these 3 simple steps (takes ~10 minutes total, **\$0/month**).

---

## Step 1: Create Your Cloud PostgreSQL Database (Neon or Supabase)
1. Go to **https://neon.tech** (or **https://supabase.com**) and sign in with GitHub.
2. Click **Create Project** → name it `resilience-os`.
3. Copy your **PostgreSQL Connection String** (it looks like `postgresql://user:pass@ep-xxxx.neon.tech/neondb?sslmode=require`).

---

## Step 2: Deploy the Python AI Backend on Render (Docker)
1. Go to **https://render.com** and sign in with GitHub.
2. Click **New + → Blueprint** (or **Web Service**) and select your repo: `WasimMdRahman/Resilience-Supply-Chain-Engine`.
3. Render automatically reads [`render.yaml`](render.yaml) and [`backend/Dockerfile`](backend/Dockerfile).
4. Add these 2 Environment Variables in Render:
   - `DATABASE_URL` = *(paste your Neon/Supabase PostgreSQL URL from Step 1)*
   - `FRONTEND_ORIGIN` = *(leave as `https://resilience-os.pages.dev` for now — you can update it after Step 3)*
5. Click **Deploy**. Wait ~3–4 minutes while Docker installs Python + trains your local AI models inside the container.
6. Copy your live Render URL (e.g., `https://resilience-os-api.onrender.com`) and verify `https://resilience-os-api.onrender.com/api/health` returns `{"status":"ok"}`.

---

## Step 3: Deploy the Frontend on Cloudflare Pages
1. Go to **https://dash.cloudflare.com** → **Workers & Pages → Create → Pages → Connect to Git**.
2. Select your repo: `WasimMdRahman/Resilience-Supply-Chain-Engine`.
3. Use these exact Build Settings:
   - **Root directory:** `frontend`
   - **Build command:** `npm run build`
   - **Build output directory:** `out`
4. Add 1 Environment Variable:
   - `NEXT_PUBLIC_API_URL` = `https://resilience-os-api.onrender.com` *(your Render URL from Step 2, no trailing slash)*
5. Click **Save and Deploy**. In ~60 seconds, your live global app will be online on `https://<your-project>.pages.dev`!

*(Note: CORS on the backend automatically allows all `*.pages.dev` origins, and you can also attach a custom domain in Cloudflare Pages → Custom Domains anytime.)*
