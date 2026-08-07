# Screenshot Annotator

A small, fully client-side tool for marking up screenshots: paste or drop an
image, draw arrows/rectangles/ellipses/lines/freehand marks/text over it, then
copy the result straight back to your clipboard to paste into a chat.

No backend, no image upload anywhere — everything happens in the browser.

## Features

- **Input:** paste (Ctrl/Cmd+V), drag & drop, or file picker
- **Tools:** select/move/resize, arrow, rectangle, ellipse, line, freehand
  pen, text
- **Style controls:** color swatches + custom color picker, adjustable
  stroke/font size, per-shape (select a shape to restyle it)
- **Undo/redo**, delete selected, clear all
- **Output:** "Copy Image" button copies the flattened PNG to the system
  clipboard; "Download" saves a PNG file as a fallback
- Keyboard shortcuts: `V` select, `A` arrow, `R` rect, `O` ellipse, `L` line,
  `P` pen, `T` text, `Ctrl+Z` / `Ctrl+Shift+Z` undo/redo, `Delete` remove
  selected, `Esc` deselect

## Running locally

No build step. Any static file server works, e.g.:

```bash
npx serve .
```

Then open the printed `localhost` URL.

## Deploying (GitHub → Vercel → screentool.edmr.dev)

1. Push this folder to a new GitHub repo.
2. In Vercel, "Add New Project" → import that repo. Framework preset:
   **Other** (static site, no build command needed).
3. Once deployed, go to the project's **Settings → Domains** and add
   `screentool.edmr.dev`, then add the CNAME/A record Vercel gives you at
   your DNS provider for `edmr.dev`.
4. Vercel issues HTTPS automatically — required for clipboard access to work.

## Embedding in Wix

1. In the Wix editor, add an **Embed → Embed a Site** (or "Custom Embed" /
   HTML iframe) element.
2. Point it at `https://screentool.edmr.dev`.
3. **Clipboard permissions caveat:** browsers only allow `navigator.clipboard`
   read/write inside an iframe if the parent page's iframe tag grants it
   (`allow="clipboard-read; clipboard-write"`). Many site builders, including
   Wix's embed widget, don't expose a way to add that attribute to the iframe
   they generate. In practice:
   - **Paste-in almost always works** — the browser's native paste event
     doesn't need that permission grant, just a click inside the embedded
     tool first so it has focus, then Ctrl+V.
   - **Copy-out (the "Copy Image" button) may be blocked** if Wix's iframe
     doesn't grant `clipboard-write`. The tool detects this automatically
     and falls back to downloading a PNG instead, with a toast message
     explaining what happened.
   - Test this once the embed is live. If copy-to-clipboard is blocked,
     the practical workaround is opening `screentool.edmr.dev` directly in
     its own browser tab (not embedded) for the copy step — same tool, just
     without the iframe restriction. You could link a "Open full tool" button
     from the Wix page for this.

## Notes

- Screenshots never leave the browser — no server, no storage, no analytics.
- Canvas keeps the original image resolution internally, so the copied/
  downloaded PNG is full quality even if displayed smaller on screen.
