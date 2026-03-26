# Logo Downloader

A Node.js script that batch-downloads 200×200px PNG logos for a list of tools using the [logo.dev](https://www.logo.dev) API.

Give it a CSV of tool names + website URLs — it fetches a clean square logo for each one and saves them to `./logos/`.

---

## Requirements

- Node.js 18+ (uses built-in `fetch`)
- A free [logo.dev](https://www.logo.dev) API token

---

## Setup

**1. Clone the repo and install dependencies**

```bash
git clone <repo-url>
cd logo-downloader
npm install
```

**2. Get your logo.dev token**

- Go to [logo.dev](https://www.logo.dev) → Sign Up → Dashboard
- Copy your token (starts with `pk_`)

**3. Add your token to the script**

Open `download-logos.mjs` and replace the placeholder on line 25:

```js
LOGO_DEV_TOKEN: process.env.LOGO_DEV_TOKEN || "pk_YOUR_TOKEN_HERE",
```

Or pass it as an environment variable (no file edit needed):

```bash
LOGO_DEV_TOKEN=pk_your_token node download-logos.mjs
```

---

## CSV Format

Your CSV must have these two columns (headers matter):

| name | website_url |
|------|-------------|
| Notion | https://notion.so |
| Arc Search | https://arc.net |
| Figma | https://www.figma.com/pricing |

- `name` — the tool name (used for the output filename)
- `website_url` — any URL format works, the script extracts the domain automatically

The default file is `tools.csv` in the same folder.

---

## Usage

```bash
# Run with default tools.csv
node download-logos.mjs

# Or use npm
npm start

# Use a different CSV file
node download-logos.mjs --csv=mytools.csv

# Download at a larger size (default is 200)
node download-logos.mjs --size=512
npm run large
```

---

## Output

```
logos/
  notion.png
  arc_search.png
  figma.png
  ...

download-report.csv   ← status of every tool (success/cached/failed/no_url)
```

**File naming:** lowercase, spaces and special characters replaced with `_`
- `Arc Search` → `arc_search.png`
- `Figma` → `figma.png`

---

## How it works

1. Reads the CSV and extracts the domain from each URL
2. Calls `https://img.logo.dev/{domain}?token=...&size=200&format=png&retina=true`
3. Saves the PNG to `./logos/`
4. Skips tools whose logo file already exists and is > 500 bytes (safe to re-run)
5. Waits 250ms between requests to be gentle on the API
6. Writes `download-report.csv` with the result for every row

---

## Re-running safely

The script is safe to run multiple times. Already-downloaded logos are skipped — only missing ones are fetched. This means you can:

- Add new tools to the CSV and re-run → only new ones download
- Stop mid-run and restart → picks up where it left off

---

## Handling failures

After the run, check `download-report.csv` for rows with `status = failed`. This means logo.dev doesn't have a logo for that domain yet.

Options:
- Request the logo at [logo.dev/update](https://www.logo.dev/update), then re-run
- Manually download a logo and place it in `./logos/toolname.png`

---

## Config reference

All options are in the `CONFIG` block at the top of `download-logos.mjs`:

| Option | Default | Description |
|--------|---------|-------------|
| `LOGO_DEV_TOKEN` | `pk_YOUR_TOKEN_HERE` | Your logo.dev API token |
| `CSV_FILE` | `tools.csv` | Input CSV file path |
| `COL_NAME` | `name` | Column name for tool name |
| `COL_URL` | `website_url` | Column name for website URL |
| `SIZE` | `200` | Logo size in pixels (square) |
| `FORMAT` | `png` | Output format (png recommended) |
| `OUTPUT_DIR` | `./logos` | Folder to save logos |
| `REPORT_FILE` | `download-report.csv` | Output report path |
| `DELAY_MS` | `250` | Delay between API requests (ms) |
