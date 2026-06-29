# EazyMoney — Deploy Guide

## Step 1: Set up Supabase tables

1. Go to https://supabase.com and open your project
2. Click **SQL Editor** in the left sidebar
3. Paste and run the contents of `setup.sql` (included in this folder)
4. You should see "Success" — your tables are ready

## Step 2: Change your PIN (important!)

Open `.env` and change the PIN from 1234 to something only you and your staff know:

```
VITE_APP_PIN=your4digitpin
```

## Step 3: Deploy to Vercel

### Option A — Drag and drop (no GitHub needed, easiest)

1. Run this in your terminal inside the eazymoney-pwa folder:
   ```
   npm install
   npm run build
   ```
   This creates a `dist/` folder.

2. Go to https://vercel.com and sign up (free)
3. Click **Add New → Project**
4. Choose **"Deploy from local"** or drag the `dist/` folder into Vercel
5. Done — Vercel gives you a live URL like `https://eazymoney-xyz.vercel.app`

### Option B — GitHub (best for future updates)

1. Create a free GitHub account at https://github.com
2. Create a new repository called `eazymoney`
3. Push this folder to it:
   ```
   git init
   git add .
   git commit -m "EazyMoney PWA"
   git remote add origin https://github.com/YOURUSERNAME/eazymoney.git
   git push -u origin main
   ```
4. Go to https://vercel.com → **Add New → Project → Import Git Repository**
5. Select your repo
6. Under **Environment Variables**, add:
   - `VITE_SUPABASE_URL` = https://cdpyixwjqyhvrlcojaqa.supabase.co
   - `VITE_SUPABASE_KEY` = sb_publishable_Hd6OB5GkuKS8VXwAdjaFqA_w1jNzS1U
   - `VITE_APP_PIN` = your4digitpin
7. Click **Deploy**

> With Option B, every future update you push to GitHub auto-deploys to Vercel.

## Step 4: Install on phones (Add to Home Screen)

On each phone:
1. Open the Vercel URL in the phone's browser (Chrome on Android, Safari on iPhone)
2. **Android**: Tap the 3-dot menu → "Add to Home Screen"
3. **iPhone**: Tap the Share icon → "Add to Home Screen"

The app will appear as an icon on the home screen, open full-screen like a native app, and work offline for viewing cached data.

## Step 5: All phones share the same data

Because the data is in Supabase (cloud), every phone that opens the app and logs in with the PIN sees the same customers, loans, and payments in real time. Tap the refresh icon (top right) to manually sync.
