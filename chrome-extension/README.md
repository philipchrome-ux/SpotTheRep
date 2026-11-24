# SpotTheRep — Chrome Extension (Manifest V3)

Scans eBay clothing listings with Gemini AI directly from the item page.

## Install (unpacked)

1. Open Chrome and go to `chrome://extensions`.
2. Turn on **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this `chrome-extension/` folder.
4. Open any eBay item page and click **Scan with SpotTheRep** under the Buy It Now box.

## Files

- `manifest.json` — MV3 manifest; content script matches `*://*.ebay.co.uk/itm/*` and `*://*.ebay.com/itm/*`.
- `content.js` — injects the scan button, opens the slide-over drawer, scrapes the listing
  (title, price, condition, item specifics, up to 10 full-resolution photos), fetches
  authoritative listing data from the SpotTheRep edge function, then calls Gemini with
  Structured Outputs (primary `gemini-3.8-flash`, fast failover to `gemini-3.5-flash-lite`).
- `background.js` — toolbar icon toggles the drawer on item pages; seeds default settings.
- `options.html` / `options.js` — choose drawer vs. web-app popup window; set the app URL.
- `onboarding.html` — shown once after install.
- `icons/` — toolbar and store icons.

## Notes

- The Gemini API key is stored in the extension's own storage (`chrome.storage.local`);
  it is asked for on first scan and can also be mirrored from the web app key.
- The drawer shares the same EPN click-log key (`fitcheck-epn-clicks`) schema as the web app.
- "Open in web app window" opens `{appUrl}/share-target?url={current page}` so the installed
  PWA runs the scan with all of its existing context.
