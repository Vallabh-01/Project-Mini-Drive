# Mini Drive 2.0

A private file workspace built with React, JavaScript, plain CSS, Express and PostgreSQL. Try the local demo with real files, or create an account to keep your own workspace across restarts.

## Run on Windows, macOS or Linux

Use Node.js 24 LTS with npm. Run these commands in the repository root on the `v2-redesign` branch.

```sh
npm ci
npm run demo
```

If you switched from the old two-package layout, stop any old dev servers first. Install and run from the root only. Vite resolves React and React DOM from the root even if an older copy still exists in `Frontend/node_modules`.

Open [Mini Drive](http://127.0.0.1:5000) and select **Explore demo workspace**. Each click starts a fresh local account with four folders and ten small downloads. The account has a random password. Create a regular account if you want to sign in again after logging out.

No MongoDB, external database or API keys are required for the local demo. The first start initializes PGlite, an embedded PostgreSQL build. The database lives in `.data/postgres` and private file contents in `.data/uploads`. Keep both directories together. This version starts fresh and does not import, change or delete previous MongoDB data or uploads.

| Command | Purpose |
| --- | --- |
| `npm test` | Run isolated integration tests with PostgreSQL in memory and temporary file storage |
| `npm run build` | Build the React frontend and plain CSS with Vite |
| `npm start` | Serve the API and the last frontend build on port 5000 |
| `npm run dev` | Start Vite with live updates in a second terminal while the API is running on port 5000 |

## A two-minute walkthrough

1. Open **Projects** and drop a text file into it. Click the filename to preview it. Rename it, star it and locate it with Ctrl+K.
2. Upload the same contents with another name. Open **Activity** to see how many files have matching contents. Filter the event history by filename or request ID.
3. Use **Share** to grant another registered user access by email or create a download link. Try the link in a private window. Revoke it and try again. Local links work only on the machine running Mini Drive.
4. Move a file to the recycle bin. Storage used stays the same until permanent deletion. Restore the file and verify that previous shares remain revoked.

## How it works

- The React components use JavaScript (JSX), Lucide, Axios and TanStack Query. All styles live in [Frontend/style.css](Frontend/style.css). The same Express server serves the frontend and API. Vite proxies API calls during development.
- The SQL schema is in [Backend/schema.sql](Backend/schema.sql). A folder is an item with a parent, scoped to its owner. The database and file adapters live in [Backend/services.js](Backend/services.js). All API routes are in [Backend/app.js](Backend/app.js).
- The server assigns a random storage key, keeps the original name as metadata and computes a SHA-256 content digest. Duplicate marking is per account, including items in the bin. Each copy counts toward the quota.
- Uploads are limited to 50 MiB per file and 500 MiB per account. Concurrent quota checks lock the owner row. Only empty folders can enter the bin. Move children out or permanently remove deleted children first.
- Sessions last one day, or seven days with Remember me. Generate a single-use recovery code in Settings before you forget your password. Password changes invalidate old recovery codes. Recovery signs out existing sessions. There is no email delivery.
- Shares expire after 1, 7 or 30 days. Anyone holding a download link has read access until expiry, revocation or trashing. The server stores a digest of the link token. Share only non-sensitive test files during a demo.
- Previews support common raster images, PDFs and plain text under 15 MB. The text preview shows the first 5,000 bytes. The Activity view lists the latest 100 account changes.

## Hosted configuration

Use a dedicated PostgreSQL database with permission to create the private `drive` schema and a private Supabase Storage bucket. Set the server environment using [.env.example](.env.example). Never put the service role key in frontend configuration. Use an encrypted database connection and serve the app over HTTPS. Set `NODE_ENV=production` when starting the built server. Hosted mode requires both services, uses secure cookies and disables demo creation. Build with dev dependencies installed before switching to production.

The local setup is intended for a portfolio demo. Before opening registration to the public, add verified email addresses, request and storage abuse controls, malware scanning, backups and a cleanup job for orphaned storage objects. Files are buffered in memory and storage changes are separate from database transactions. Large libraries need pagination. Bulk changes use separate requests and can partially succeed. Resumable uploads, version history and a cross-account admin console are outside this release.
