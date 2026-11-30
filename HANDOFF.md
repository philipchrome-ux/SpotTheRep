Continue helping me build my SpotTheRep app.

### Tech Stack & Hosting
- Repo: GitHub (`philipchrome-ux/SpotTheRep`)
- Frontend: React + Vite + Tailwind CSS + TypeScript, hosted on Vercel
- Backend: Supabase Edge Function `ebay-search` (uses `EBAY_CLIENT_ID` and `EBAY_CLIENT_SECRET` Production keys for `EBAY_GB` UK listings, zero external Deno imports, returns HTTP 200 JSON)
- AI Engine: Google Gemini (`@google/generative-ai`, `VITE_GEMINI_API_KEY`) returning structured JSON (`ForensicResult` with `authenticityScore` 0–1000, `fairMarketValueGBP`, `rrpGBP`, `secondhandLowGBP`, `secondhandHighGBP`, `valueForMoneyScore`, `sixMonthTrend`, `recentSoldComps`, `componentBreakdown`, `passedChecks`, `redFlags`, `sellerQuestions`, `caseId`)

### Key Files
- `src/App.tsx` (Header, scan credits badge, 4-tab navigation: Search & Check, Other Sites, My Vault, Seller Studio)
- `src/components/ScannerTab.tsx` (Scan levels, Engine selector, Upload Screenshots / Paste eBay URL toggle, Live eBay UK search & filters, New Upload & Scan reset)
- `src/components/ForensicReportCard.tsx` (Full forensic report with circular confidence ring, Authenticity Index, Counterfeit Threat Meter, Price Intelligence + 6-month trend + UK sold comps, Guardrails, Component Breakdown, Evidence, Seller Questions, Security Seal, Scan Another Listing button)
- `src/lib/gemini.ts` & `src/lib/supabase.ts` & `src/index.css`
- `supabase/functions/ebay-search/index.ts`

### Strict Rules for Every Response
1. **WCAG AAA High Contrast Only:** Never use white or light-gray text on light/white/yellow backgrounds. Always use dark ink (`#0f172a` / `text-slate-950`) on light surfaces and pure white (`#ffffff`) on dark navy/blue buttons.
2. **One File at a Time:** Never overwrite multiple files at once or break existing TypeScript interfaces. Always provide complete, copy-pasteable code blocks with zero missing closing tags.
3. **Preserve Working Features:** Never remove existing UI sections or downgrade the detailed forensic report.

### Current Task
[TYPE WHAT YOU WANT TO DO NEXT HERE]
