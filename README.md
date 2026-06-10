# Fuel Plan — Race Day Gel Calculator

Science-based gel calculator for endurance runners. Calculates how many gels you need, when to take them, and caffeine timing — based on Jeukendrup (2014) and ACSM guidelines.

## Features

- **Duration-based carb targets** — 30 → 60 → 90 g/h ramp, not bodyweight
- **Three intake tiers** — New to gels (floor dose), Standard (race guideline), Gut-trained (custom g/h)
- **Caffeine gel timing** — 1–2 gels, mg/kg dosing, placed for peak performance
- **Beginner-safe** — rehearsal warnings, gel alternatives, race morning guidance
- **PWA** — installs on phones, works offline

## Deploy to Vercel

### Option A: One-click (recommended)

1. Push this folder to a GitHub repo
2. Go to [vercel.com/new](https://vercel.com/new)
3. Import the repo → Vercel auto-detects Vite → click Deploy
4. Done. Add a custom domain in Settings → Domains if you want

### Option B: CLI

```bash
npm install
npm run build        # builds to /dist
npx vercel --prod    # deploys, follow prompts
```

## Local development

```bash
npm install
npm run dev          # http://localhost:5173
```

## Science references

- Jeukendrup, A. E. (2014). A step towards personalized sports nutrition: carbohydrate intake during exercise. *Sports Med*, 44 Suppl 1: 25-33.
- ACSM Position Stand (2009). Exercise and fluid replacement. *Med Sci Sports Exerc*, 41: 709-31.
- Jeukendrup, A. E. (2008). Carbohydrate feeding during exercise. *Eur J Sport Sci*, 8: 77-86.
- Spriet, L. L. (2014). Exercise and sport performance with low doses of caffeine. *Sports Med*, 44 Suppl 2: 175-84.

## License

MIT — do whatever you want with it.
