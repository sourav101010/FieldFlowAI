# FieldFlow web app

React + TypeScript + Vite. It talks to the FastAPI backend in `../fieldflow-backend`; it never connects to the database itself.
The run steps are in the `README.md` one folder up.

| Where | What |
|---|---|
| `src/api.ts` | every call to the backend |
| `src/i18n.tsx` | all Bangla and English text, and translations of backend error messages |
| `src/auth.tsx` | sign-in, sign-out, the saved session |
| `src/google.tsx` | the Google button |
| `src/assistant.tsx` | the "Ask AI" chat |
| `src/pages/` | the screens |
| `src/ui.tsx`, `src/styles.css` | shared parts and styling |

The photos in `public/photos` are from Unsplash, see `CREDITS.md` there.

`npm run build` checks the types and writes the finished site to `dist/`.

`npm start` builds the site and serves it: fast, for normal use and for showing it. `npm run dev` shows code changes at once, but loads slower.

If the backend runs somewhere other than port 8000 on this computer, copy `.env.example` to `.env` and change `VITE_API_URL`.
