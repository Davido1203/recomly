# Recommendy — MVP Boilerplate

Contains:
- `backend/server.js` (Express API with staff code flow, package sizes 5/10/20/30, €7 reward const)
- `prisma/schema.prisma`, `prisma/seed.js`
- `web/` (Next.js pages: `/r/[referralId]`, `/merchant`)
- `openapi.yaml`
- `.env.example`, `web/.env.local.example`

## Run

```bash
npm i
npx prisma generate
npx prisma migrate dev --name init_recommendy
node prisma/seed.js
npm run dev   # backend :4000
```

Front-end:

```bash
cd web
npm i
cp .env.local.example .env.local
npm run dev   # :3000
```

## Notes
- Reward is **€7** to the **referrer** on **CONFIRMED**.
- Packages: **5/10/20/30** scans; free 3 scans on onboarding.
- `GET /billing/packages` returns the configured sizes and prices.
