# Capstone Club

Capstone Club is a live project-selection board for the Costa Rica Big Data School Capstone Hackathon. Students can explore 12 illustrated projects and join, switch or leave a project. One cartoon person represents one selection. A separate projector view at `/?view=projector` shows aggregate team sizes, which refresh roughly every two seconds.

## Build and test

Use Node.js 24 or later. The project has no npm dependencies.

```sh
npm run build
npm test
```

The integration tests use an in-memory SQLite database to exercise the Worker’s project assets, authenticated voting, shared counts, and project switching.

## Deploy

The build produces a Cloudflare Worker entry point at `dist/server/index.js`. The original deployment uses ChatGPT Sites for sign-in and access control and a Cloudflare D1 database bound as `DB` for selections.

To deploy in an authorized ChatGPT Sites project, configure that project’s hosting manifest using `.openai/hosting.example.json` as a starting point and add the new project’s `project_id`. Include the migration in `drizzle/` when packaging the Worker. Apply migrations through the hosting workflow before serving requests.

The Worker trusts an authenticated user ID supplied by the ChatGPT Sites gateway. Other hosting environments need a trusted authentication gateway or a replacement for that identity integration before exposing voting routes. The production database and attendee access list are configured separately from this repository.

## Public GitHub Pages deployment

GitHub Pages serves the public interface. A separate Worker and D1 database store choices and return live counts. This version uses an anonymous ID stored in each browser. It counts one current choice per browser, so opening a different browser can create another choice. Deploy it with a fresh database.

1. In Cloudflare, create a D1 database named `capstone-club-votes` using `npx wrangler d1 create capstone-club-votes`.
2. Copy `wrangler.example.jsonc` to `wrangler.jsonc`. Fill in the D1 database ID and set `PAGES_ORIGIN` to the GitHub Pages origin, without the repository path.
3. Run `npx wrangler d1 migrations apply DB --remote`, then `npx wrangler deploy`.
4. In the GitHub repository, set the Actions variable `CAPSTONE_API_URL` to the deployed Worker URL ending in `/api/board`. Under **Settings → Pages**, select **GitHub Actions** as the publishing source.
5. Push to `main` or run **Publish Capstone Club** from the Actions tab. Use the URL from the successful deployment when sharing with students.

Run `CAPSTONE_API_URL=https://your-worker.workers.dev/api/board npm run build:pages` to build the static files locally in `dist/pages`.

### Deploy the API from GitHub Actions

1. Add an account-scoped Cloudflare API token as the Actions secret `CLOUDFLARE_API_TOKEN`. The token needs Workers Scripts and D1 write permissions. Add the Cloudflare account ID as the Actions variable `CLOUDFLARE_ACCOUNT_ID`.
2. Run **Deploy live voting API** on `main`. The workflow creates or reuses the database, applies migrations, deploys the Worker and verifies it responds to the GitHub Pages origin.
3. Copy the API URL from the successful run summary into the Actions variable `CAPSTONE_API_URL`. Run **Publish Capstone Club** after selecting GitHub Actions as the Pages publishing source.
