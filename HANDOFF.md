# SpotTheRep — Project Handoff & Context Prompt

Continue helping me build my **SpotTheRep** app.

### Tech Stack & Hosting
- **Repository:** GitHub (`philipchrome-ux/SpotTheRep`)
- **Frontend:** React + Vite + Tailwind CSS + TypeScript, hosted on Vercel
- **Backend:** Supabase Edge Function `ebay-search` (uses `EBAY_CLIENT_ID` and `EBAY_CLIENT_SECRET` Production keys for `EBAY_GB` UK listings, zero external Deno imports, returns HTTP 200 JSON diagnostics)
- **AI Engine:** Google Gemini (`@google/generative-ai`, `VITE_GEMINI_API_KEY`) returning structured JSON (`ForensicResult` with `authenticityScore` 0–1000, `fairMarketValueGBP`, `rrpGBP`, `secondhandLowGBP`, `secondhandHighGBP`, `valueForMoneyScore`, `sixMonthTrend`, `recentSoldComps`, `componentBreakdown`, `passedChecks`, `redFlags`, `sellerQuestions`, `stockPhotoStatus`, `sellerRiskNote`, and `caseId`)

### Key Files
- `src/App.tsx` — Sticky header, scan credits badge, 4-tab navigation (`Search & Check`, `Other Sites`, `My Vault`, `Seller Studio`)
- `src/components/ScannerTab.tsx` — Scan level cards, Engine selector accordion, Upload Screenshots / Paste eBay URL toggle, Live eBay UK search & filter pills, `New Upload & Scan` reset flow
- `src/components/ForensicReportCard.tsx` — Full forensic report (circular confidence ring, Authenticity Index `0–1000`, Counterfeit Threat Meter, Price Intelligence + 6-month trend sparkline + UK sold comps + Flip Calculator, Component Breakdown, Evidence, Buyer Protection Guardrails, Seller Questions checklist, Security Seal, `Scan Another Listing` button)
- `src/lib/gemini.ts` & `src/lib/supabase.ts` & `src/index.css`
- `supabase/functions/ebay-search/index.ts`

### Strict Rules for Every Response
1. **WCAG AAA High Contrast Only:** Never use white or light-gray text on light/white/yellow backgrounds. Always use dark slate ink (`#0f172a` / `text-slate-950`) on light surfaces and pure white (`#ffffff`) on dark navy/blue buttons.
2. **One File at a Time & Clean Code:** Never overwrite multiple files at once or break existing TypeScript interfaces. Always provide complete, syntax-checked code blocks with zero missing closing tags or brackets.
3. **Preserve Working Features:** Never remove existing UI sections or downgrade the detailed forensic report.
4. **"new tab" Trigger Command:** Whenever I type the exact phrase **`new tab`**, immediately output a fresh, updated version of this `HANDOFF.md` prompt (in a clean copyable code block) incorporating all changes, bug fixes, and next steps from our current session so I can start a fast new chat tab without losing context.

### What to Work on Next (Roadmap)
1. **Wire Real eBay UK Comps into the Forensic Report:** Connect live `ebay-search` sold/active UK listings directly into `ForensicReportCard.tsx`'s `Recent UK Sold Comps` and `Fair Market Value` benchmark so valuations use real-time market data alongside Gemini's estimate.
2. **Persist Scans to Supabase (`My Vault`):** Save completed `ForensicResult` reports and `caseId` certificates to a Supabase Postgres table so users can view, search, and reload past scans in the **My Vault** tab across sessions.
3. **Public Certificate Verification Route (`/verify/:caseId`):** Build a clean public verification view for `spottherep.app/verify/:caseId` so buyers can verify Seller QR Certificates.
4. **Seller Studio Badge & QR Exporter:** Upgrade the **Seller Studio** tab to generate downloadable/printable QR verification cards for authentic items.

### Current Task
[TYPE WHAT YOU WANT TO DO NEXT HERE]

