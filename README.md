# Mini Drive 2.0

An academic file manager built with React, JavaScript, plain CSS, Express and PostgreSQL. Accounts, files and activity history persist across sessions. Use only non-sensitive test files.

![Mini Drive workspace with folders, file actions and the storage meter](docs/workspace.png)

[Open Mini Drive](https://mini-drive-vallabh-rkei.onrender.com) · [Dark mode](docs/dark.png) · [Two-minute walkthrough](#a-two-minute-walkthrough) · [Deploy on Render](#deploy-on-render)

## Run on Windows, macOS or Linux

Use Node.js 24 LTS with npm. Run these commands in the repository root.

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
- Uploads are limited to 5 MiB per file, 25 MiB per account and 800 MiB across all accounts. The UI labels these binary units as MB. The owner row lock protects folder changes. A PostgreSQL transaction lock serializes the total space check across accounts. Items in the recycle bin count until permanently deleted. Older accounts above quota retain their files and can download or remove them. Only empty folders can enter the bin. Move children out or permanently remove deleted children first.
- Sessions last one day, or seven days with Remember me. Generate a single-use recovery code in Settings before you forget your password. Password changes invalidate old recovery codes. Recovery signs out existing sessions. There is no email delivery.
- Shares expire after 1, 7 or 30 days. Anyone holding a download link has read access until expiry, revocation or trashing. The server stores a digest of the link token. Share only non-sensitive test files during a demo.
- Previews support common raster images, PDFs and plain text under 15 MB. The text preview shows the first 5,000 bytes. The Activity view lists the latest 100 account changes.

## Deploy on Render

The [Blueprint](render.yaml) runs the built frontend and API together on one free Node web service in Singapore. Supabase provides durable storage. Mini Drive handles passwords and sessions itself. Guest workspaces are local only.

```mermaid
flowchart LR
  Browser[React in browser] -->|HTTPS| App[Express on Render]
  App -->|Accounts and file metadata| DB[(Supabase PostgreSQL)]
  App -->|Private file contents| Bucket[Supabase Storage]
```

1. Create a dedicated [Supabase Free project](https://supabase.com/dashboard/new) in Singapore if available. Save the database password securely. Confirm the organization is on the Free plan.
2. Create a login-only role named `minidrive_app` under Database → Roles. Keep its generated password private. In SQL Editor, run [schema.sql](Backend/schema.sql) as the project owner and then run [runtime.sql](Backend/runtime.sql) once. Only the backend role receives access to the six application tables.
3. In Render, create a Blueprint from this repository and select the branch containing `render.yaml`. Confirm the single web service uses the Free plan. No Render disk or Render database is needed.
4. Supply these three values directly in Render when prompted. Keep them out of Git, client code, screenshots and chat.

| Render variable | Source in Supabase |
| --- | --- |
| `DATABASE_URL` | Connect → Session pooler → URI, port 5432. Use the username `minidrive_app.PROJECT_REF` with your actual project reference and the URL-encoded role password. The server verifies the TLS certificate. |
| `SUPABASE_URL` | The project's HTTPS URL, without an API path. |
| `SUPABASE_SECRET_KEY` | Project Settings → API Keys → Secret key. Use a server-side key beginning with `sb_secret_`. |

The service checks for a private bucket named `minidrive`, creates it if missing and refuses a public bucket. Hosted startup checks the existing tables. Run migrations separately as the schema owner. The local demo still initializes its own schema. Keep the schema out of the exposed Data API schemas. The service can also read an existing legacy `SUPABASE_SERVICE_ROLE_KEY`.

The database client uses `verify-full` and [Supabase’s public database CA](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt) for Supabase pooler and database hosts. Refresh `Backend/supabase-root-2021.crt` from Database Settings when Supabase rotates the certificate or before April 2031. This is a public trust certificate. No private key is stored in this repository.

### Verify the deployment

- Check that `/healthz` returns 200 and `/api/config` reports `demo` as false.
- Register, upload a small test file and sign out. Sign back in after a service restart and compare the downloaded file with the original.
- Open a share link in a private browser, revoke it and confirm that the link returns 404. Delete the test file permanently to release its quota.

### Scope and limits

Registration allows five attempts per IP every 15 minutes. File and folder creation allows 30 requests per account each minute. Downloads and previews share a limit of 60 requests per IP per minute. Counters reset on process restart. Exceeding a limit returns HTTP 429 with a retry interval.

The app is for coursework and interviews. Email ownership is unverified. Use generated recovery codes and avoid confidential files. Uploads are buffered in memory. Database transactions and storage writes are separate, so orphaned objects can require cleanup. There is no malware scanning or automatic backup. The application quota cannot cap provider bandwidth, database usage or charges. Review [Render free limits](https://render.com/docs/free) and [Supabase quotas](https://supabase.com/pricing) before sharing a public link.

The automated suite covers the local database, API and Storage SDK with simulated remote responses. It does not require live cloud credentials.
