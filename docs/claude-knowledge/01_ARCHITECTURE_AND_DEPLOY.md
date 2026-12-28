# 01 — Architecture, Environment & Deployment

## 1. 0đ Production Architecture (Why No Blaze Plan)

Google Cloud Billing in Vietnam required an 800,000đ prepayment for Firebase Blaze (Cloud Functions + Cloud Storage). Therefore, HVEDU v1.0+ runs on a **100% 0đ production stack**:

| Layer | Service | Exact Config |
|---|---|---|
| Frontend SPA | **Vercel Hobby (Free)** | Live: `https://hvedu-hyvong-lmgz.vercel.app` · GitHub: `hiendo-creator/hvedu-hyvong` (`main`) · Root Directory: **`client`** |
| Backend API (14 actions) | **Vercel Serverless Function** | `client/api/fn.js` → `POST /api/fn` · `maxDuration: 30s`, `bodyParser.sizeLimit: 6mb` · Verifies Firebase ID Token via `firebase-admin` |
| Auth | **Firebase Auth (Spark Free)** | Project `hvedu-hyvong` (Project Number `995863433`) · Email/Password · Auth UID === `users/{uid}` |
| Database | **Cloud Firestore (Spark Free)** | Region `asia-southeast1` · 10 collections + `Meta` cache doc |
| Live Presence | **Firebase RTDB (Spark Free)** | `https://hvedu-hyvong-default-rtdb.asia-southeast1.firebasedatabase.app` |
| Avatars / Media | **Cloudinary (Free)** | `cloud_name: xllpqcvq` · Folders: `HVEdu/avatars/teacher`, `HVEdu/avatars/children` |
| AI Summary (Optional) | **Gemini API** | `@google/genai` (`gemini-2.5-flash`) with graceful deterministic Vietnamese fallback if `GEMINI_API_KEY` is blank |

> **IMPORTANT**: `firebase/functions/` is **LEGACY / UNUSED** on Spark Free. Do **NOT** edit `firebase/functions/src/index.ts` expecting it to affect production — ALL live backend code is in `client/api/fn.js` (production) and mirrored in `client/src/firebase/localStore.ts` (local dev mode)!

---

## 2. Exact Vercel Configuration (`client/vercel.json`)

```json
{
  "installCommand": "npm install --legacy-peer-deps",
  "buildCommand": "CI=false GENERATE_SOURCEMAP=false npm run build",
  "outputDirectory": "build",
  "functions": { "api/fn.js": { "maxDuration": 30 } },
  "rewrites": [{ "source": "/((?!api/).*)", "destination": "/index.html" }]
}
```

- **Why `--legacy-peer-deps`**: React 19 + `react-scripts@5.0.1` has peer dependency warnings; without this flag, `npm install` fails on Vercel.
- **Why `CI=false`**: Create React App treats ESLint warnings as fatal errors in CI (`CI=true`).
- **Why `/((?!api/).*)`**: Ensures SPA client routes (`/home/...`, `/login`) serve `index.html` while `/api/fn` hits the Node.js serverless function.
- **Cache Headers**: `/static/*` is cached 1 year immutable; `/index.html` is `no-cache, no-store, must-revalidate`.
- **Root Directory in Vercel Dashboard**: MUST stay **`client`** (NOT `./`).
- **Public website (2026-12-15)**: two more rewrites come **before** the SPA catch-all: `/blog/:slug` → `/api/share?slug=:slug` only when the `user-agent` header matches a link-preview bot (Facebook, Zalo, Messenger…), and `/sitemap.xml` → `/api/sitemap`. `api/share.js` / `api/sitemap.js` use the same Firebase env vars as `fn.js` (shared init in `api/_site.js`). Details: 08 §5.

---

## 3. Environment Variables & Local Secrets (Names Only — NEVER Commit Values!)

### A. Vercel Dashboard → Project Settings → Environment Variables (`Production` & `Preview`)
| Variable | Purpose |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Entire JSON contents of `firebase/scripts/serviceAccountKey.json` (used by `client/api/fn.js`; supports `\n` or escaped `\\n` in `private_key`) |
| `CLOUDINARY_CLOUD_NAME` | `xllpqcvq` |
| `CLOUDINARY_API_KEY` | Cloudinary API Key |
| `CLOUDINARY_API_SECRET` | Cloudinary API Secret |
| `GEMINI_API_KEY` | *(Optional)* Google AI Studio key for AI progress report summaries |

### B. Local Machine Files (Git-ignored in `.gitignore`)
- `client/.env.local` — Sets `REACT_APP_LOCAL_MODE=true` (switches frontend to IndexedDB `localStore.ts` + `client/public/local-seed.json` so dev testing never pollutes live Firestore!)
- `firebase/scripts/serviceAccountKey.json` — Firebase Admin SDK credentials for live Firestore/Auth scripts (`hvedu-hyvong`)
- `firebase/scripts/.env` — Local Cloudinary credentials for bulk upload scripts (`upload_avatars_cloudinary.js`)
- `firebase/scripts/node_modules/` — Already has `firebase-admin` installed for quick Node admin scripts

---

## 4. How Every Layer Is Deployed

### A. Frontend + Backend API (`client/` & `client/api/fn.js`) → Vercel Auto-Deploy
Every push to `origin/main` (`https://github.com/hiendo-creator/hvedu-hyvong.git`) automatically triggers a Vercel production build & deployment (~45–90 seconds):
```powershell
cd "c:\Users\hien.do\Documents\Trung tam hy vong\HVEDU_30_11_2026"
git status
git add -A
git commit -m "feat(...): description"
git push
```

### B. Firebase Rules & Indexes (`firebase/firestore.rules`, `firestore.indexes.json`, `database.rules.json`)
- **Option 1 — Direct CLI (Fastest, signed in locally as `minhhienatta@gmail.com`)**:
  ```powershell
  cd "c:\Users\hien.do\Documents\Trung tam hy vong\HVEDU_30_11_2026\firebase"
  npx.cmd -y firebase-tools@latest deploy --only firestore:rules --project hvedu-hyvong
  npx.cmd -y firebase-tools@latest deploy --only firestore:indexes --project hvedu-hyvong
  npx.cmd -y firebase-tools@latest deploy --only database --project hvedu-hyvong
  ```
- **Option 2 — GitHub Actions (`.github/workflows/deploy-firebase.yml`)**:
  - Automatically runs on pushes touching `firebase/firestore.rules`, `firebase/firestore.indexes.json`, or `firebase/database.rules.json` if GitHub repo secrets `FIREBASE_PROJECT_ID` (`hvedu-hyvong`) and `FIREBASE_SERVICE_ACCOUNT_JSON` are configured.

### C. Adding a Custom Domain
1. **Vercel** → Project Settings → **Domains** → Add domain → configure DNS (`A` `76.76.21.21` for root or `CNAME` `cname.vercel-dns.com` for subdomain).
2. **Firebase Console** (`hvedu-hyvong`) → **Authentication → Settings → Authorized domains** → Add the new domain (otherwise Firebase Auth sign-in fails on the new domain).
3. No code changes needed (app uses relative `/api/fn` and `window.location.origin`).
