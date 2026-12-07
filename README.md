# JURIVA AI – Premium UI (Phase 01)

Design specs and a clickable prototype for the JURIVA Premium UI.

## What's here
- `Premium UI/` – 14 feature spec PDFs (how each feature works, UI animations, hover states), Desktop, Tablet and Mobile screens 01–32, hover references, theme previews.
- `Premium UI/Prototype/` – static HTML prototype (no build step).
- `Feature coverage.md` – what parts of each feature's workflow the prototype covers, and what's left.

## Run the prototype
```powershell
cd "Premium UI/Prototype"; python -m http.server 5173
```
Open http://localhost:5173. Add-ons: `?t=1`…`?t=5` palettes, `#/m/sharma/<tool>` to open a tool (overview, documents, assistant, research, summary, docqa, drafting, contract, diary, acts, translate, arguments, access), `&modal=new|export|hearing|delete|invite` for dialogs.
