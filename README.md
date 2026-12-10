# Hartech Solutions website

Static website for Hartech Solutions: homepage, product shop, product pages and a quote cart. Plain HTML, CSS and JavaScript, with no framework and no build server needed.

## Branches

| Branch | Purpose |
|---|---|
| `dev` | Day-to-day work. Open pull requests into `dev`. |
| `prod` | What goes live. Merge `dev` into `prod` only when it's ready to publish. |

## Run it locally

Open `index.html` in a browser. To test it the way it runs when hosted (security headers, the quote cart), serve the folder over HTTP, for example with the VS Code "Live Server" extension.

## Project layout

```
index.html, shop.html, product.html, quote.html   Generated pages (don't edit directly)
src/pages/        Page content, one file per page
src/partials/     Shared header and footer
css/styles.css    All styles, with light and dark themes
js/               main.js (menus, theme), catalog.js (cart, cards), shop/product/quote.js
data/products.js  Generated product catalog
assets/           Logo, self-hosted font, product photos
tools/            Build scripts (Windows PowerShell)
_headers          Security headers for Cloudflare Pages / Netlify
```

## Editing pages

1. Edit the page in `src/pages/` or the shared header and footer in `src/partials/`.
2. Rebuild the pages:
   ```powershell
   powershell -ExecutionPolicy Bypass -File tools\build-pages.ps1
   ```
3. Commit both the `src/` change and the regenerated `.html` files.

## Social and shop links

Facebook, TikTok, Shopee, Instagram and LinkedIn URLs live in one place: `src/links.json`. They're used in the top bar, the footer and the "Also find us on" cards on Shop Now. Edit the file, then run `tools\build-pages.ps1`. The build stops if a link is missing or isn't a full `https://` URL.

## Updating products

`data/products.js` and `assets/products/` are generated from Hartech's product list by `tools/build-catalog.ps1`. It cleans the data, sorts products into 8 categories, and saves a local copy of each photo. Photos already in `assets/products/` are reused rather than downloaded again.

```powershell
powershell -ExecutionPolicy Bypass -File tools\build-catalog.ps1 -Src <products.json> -OutJs data\products.js -ImgDir assets\products
```

## Security rules

- The site runs under a strict Content Security Policy (see `_headers`): no inline scripts, inline styles or event handlers, and no third-party resources. Put new code in `js/` and new styles in `css/styles.css`.
- Build DOM from data with `createElement` and `textContent`, never `innerHTML`.
- Forms are front-end only for now. The newsletter form isn't connected to anything, and the quote form opens a pre-filled email. A real backend must validate everything again on the server.

## Open items

- TikTok and Shopee links are placeholders (see `src/links.json`).
- The logo is a stand-in until Hartech sends the official file.
- One product (Seagate One Touch 1TB) has no photo.
