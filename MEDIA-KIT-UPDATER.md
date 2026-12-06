# KrotoHUB Media Kit Updater (experimental)

Open https://thenestorhd.github.io/pagina-web-eskro/actualizar-media-kit.html

1. Export the Spanish-language YouTube Studio Media Kit PDF with every relevant section enabled; select it in the updater.
2. For Kick, generate a new official shared media kit link. Try the direct URL. If Kick refuses cross-origin requests, open that link in your browser, use Ctrl+U and save the source as HTML or TXT; select the saved file instead. Do not put raw HTML, browser tokens, cookies or private dashboard URLs in the repository. The explicitly shareable official Kick Media Kit URL is the sole exception: update `media_kit_url` in `downloads/kick-media-kit-oficial.md` when renewing the public report. Jekyll generates `downloads/kick-media-kit-oficial.json`; never edit that generated manifest. A missing or invalid URL hides only the official-report button.
3. Import either or both. The importer extracts only the allowed numeric statistics and demographics. It does not execute Kick scripts. YouTube is read through a pinned PDF.js CDN module; the selected PDF is retained unchanged. Both formats are checked for channel identity, dates and required fields. The current Spanish YouTube template is supported; unknown layouts fail closed.
4. Review the preview and confirm publication authorization. Download the ZIP. It contains data/media-kit.json plus the corresponding PDF(s). The Kick PDF is generated from the official snapshot, clearly marked as a reproduction by KrotoHUB. The YouTube PDF remains byte-for-byte identical to the selected file.
5. For development tests, extract the package over the root of a local checkout of TheNestorHD/pagina-web-eskro. Review the diff, commit and push. No data is written automatically; the site will update via GitHub Pages.
6. Before publishing to the real site, use its own JSON as the base: never overwrite the production contact settings with development settings. Do not merge a development-generated data/media-kit.json into production without checking the contact form, existing platform dates and unrelated data.

Same-date reports can be used for testing; older reports are rejected. Uploading an incomplete or incompatible report does not modify anything. If importing both together and one fails, no package is produced.

## Current verification

Kick fixture matches the official snapshot of 2026-11-30 (including raw values before rounding). The YouTube parser was checked against text positions extracted from the original 2026-11-30 PDF; all eight metrics, demographic groups and interests match the existing data. The actual PDF.js/browser integration and ZIP/PDF download must be tested on the development URL. Direct Kick fetching is best effort; the saved-source option avoids needing a proxy or automation to bypass protections.

No Actions, scheduled jobs, new Worker routes or API credentials are needed. The link to the utility is shown on the development hostname only. This is not an authenticated admin dashboard; visitors cannot publish or edit data from it.
