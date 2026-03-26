/**
 * Logo Downloader
 * 
 * Give it a CSV with tool name + website URL
 * It downloads the best 1:1 square logo for each tool
 * 
 * Usage:
 *   node download-logos.mjs
 *   node download-logos.mjs --csv=mytools.csv
 *   node download-logos.mjs --size=300
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { parse } from "csv-parse/sync";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ─────────────────────────────────────────────────────────────
// ⚙️  CONFIG — only thing you MUST set is your logo.dev token
// ─────────────────────────────────────────────────────────────
const CONFIG = {
  // Get free token from https://www.logo.dev → Sign Up → Dashboard
  LOGO_DEV_TOKEN: process.env.LOGO_DEV_TOKEN || "pk_YOUR_TOKEN_HERE",

  // CSV settings — column names in your CSV
  CSV_FILE:          process.argv.find(a => a.startsWith("--csv="))?.split("=")[1] || "tools.csv",
  COL_NAME:          "name",          // tool name column
  COL_URL:           "website_url",   // tool website URL column (e.g. https://fliki.ai)

  // Logo settings
  SIZE:              parseInt(process.argv.find(a => a.startsWith("--size="))?.split("=")[1] || "200"),
  FORMAT:            "png",           // png = best for upload, transparent bg support

  // Output
  OUTPUT_DIR:        path.join(__dirname, "logos"),
  REPORT_FILE:       path.join(__dirname, "download-report.csv"),

  // Rate limiting
  DELAY_MS:          250,             // ms between requests — gentle on API
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ─────────────────────────────────────────────────────────────
// Extract clean domain from any URL format
// e.g. "https://www.fliki.ai/pricing" → "fliki.ai"
// ─────────────────────────────────────────────────────────────
function extractDomain(rawUrl) {
  if (!rawUrl) return null;
  try {
    const url = rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`;
    return new URL(url).hostname.replace(/^www\./, "").trim().toLowerCase();
  } catch {
    // Maybe it's already a bare domain like "fliki.ai"
    return rawUrl.trim().toLowerCase().replace(/^www\./, "").split("/")[0];
  }
}

// ─────────────────────────────────────────────────────────────
// Download logo from logo.dev for a given domain
// Returns: { path, source } or null
// ─────────────────────────────────────────────────────────────
async function downloadLogo(domain, toolName) {
  const safeName = toolName.replace(/[^a-z0-9]/gi, "_").toLowerCase();
  const filePath = path.join(CONFIG.OUTPUT_DIR, `${safeName}.${CONFIG.FORMAT}`);

  // Already downloaded — skip
  if (fs.existsSync(filePath)) {
    const size = fs.statSync(filePath).size;
    if (size > 500) return { path: filePath, source: "cached", domain };
  }

  const url = `https://img.logo.dev/${domain}?token=${CONFIG.LOGO_DEV_TOKEN}&size=${CONFIG.SIZE}&format=${CONFIG.FORMAT}&retina=true`;

  try {
    const res = await fetch(url);
    if (!res.ok) return null;

    const buffer = Buffer.from(await res.arrayBuffer());

    // logo.dev returns a tiny placeholder (~200 bytes) if no logo found
    if (buffer.length < 800) return null;

    fs.writeFileSync(filePath, buffer);
    return { path: filePath, source: "logo.dev", domain, size: buffer.length };
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────
async function main() {
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("  Logo Downloader");
  console.log(`  Source: ${CONFIG.CSV_FILE}`);
  console.log(`  Output: ./logos/  (${CONFIG.SIZE}×${CONFIG.SIZE}px ${CONFIG.FORMAT.toUpperCase()})`);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  // Validate token
  if (CONFIG.LOGO_DEV_TOKEN === "pk_YOUR_TOKEN_HERE") {
    console.error("❌ Set your logo.dev token first!");
    console.error("   Edit download-logos.mjs and replace pk_YOUR_TOKEN_HERE\n");
    process.exit(1);
  }

  // Load CSV
  if (!fs.existsSync(CONFIG.CSV_FILE)) {
    console.error(`❌ CSV not found: ${CONFIG.CSV_FILE}\n`);
    console.error("   Make sure your CSV has these columns:");
    console.error(`   "${CONFIG.COL_NAME}" and "${CONFIG.COL_URL}"\n`);
    process.exit(1);
  }

  const rows = parse(fs.readFileSync(CONFIG.CSV_FILE, "utf-8"), {
    columns: true, skip_empty_lines: true, trim: true,
  });

  console.log(`📄 Loaded ${rows.length} tools from CSV\n`);

  // Create output folder
  fs.mkdirSync(CONFIG.OUTPUT_DIR, { recursive: true });

  // Stats
  const stats    = { success: 0, cached: 0, failed: 0, noUrl: 0 };
  const report   = [["name", "domain", "status", "file", "reason"]];

  for (let i = 0; i < rows.length; i++) {
    const row      = rows[i];
    const toolName = row[CONFIG.COL_NAME]?.trim();
    const rawUrl   = row[CONFIG.COL_URL]?.trim();

    if (!toolName) continue;

    const prefix = `[${String(i + 1).padStart(3, "0")}/${rows.length}]`;

    // No URL provided
    if (!rawUrl) {
      console.log(`${prefix} ⚠️  ${toolName} — no URL in CSV`);
      stats.noUrl++;
      report.push([toolName, "", "no_url", "", "missing website_url column"]);
      continue;
    }

    const domain = extractDomain(rawUrl);
    if (!domain) {
      console.log(`${prefix} ⚠️  ${toolName} — invalid URL: ${rawUrl}`);
      stats.noUrl++;
      report.push([toolName, rawUrl, "invalid_url", "", "could not parse domain"]);
      continue;
    }

    process.stdout.write(`${prefix} ${toolName} (${domain}) ... `);

    const result = await downloadLogo(domain, toolName);

    if (result?.source === "cached") {
      console.log(`⏭️  already downloaded`);
      stats.cached++;
      report.push([toolName, domain, "cached", result.path, ""]);
    } else if (result) {
      const kb = (result.size / 1024).toFixed(1);
      console.log(`✅ saved (${kb} KB)`);
      stats.success++;
      report.push([toolName, domain, "success", result.path, ""]);
    } else {
      console.log(`❌ not found on logo.dev`);
      stats.failed++;
      report.push([toolName, domain, "failed", "", "no logo on logo.dev"]);
    }

    await sleep(CONFIG.DELAY_MS);
  }

  // ── Save CSV report ──────────────────────────────────────────
  const csvReport = report.map(r => r.map(v => `"${v}"`).join(",")).join("\n");
  fs.writeFileSync(CONFIG.REPORT_FILE, csvReport);

  // ── Summary ──────────────────────────────────────────────────
  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("  Done!");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`  ✅ Downloaded:   ${stats.success}`);
  console.log(`  ⏭️  Already had:  ${stats.cached}`);
  console.log(`  ❌ Not found:    ${stats.failed}   ← check download-report.csv`);
  console.log(`  ⚠️  No URL:       ${stats.noUrl}`);
  console.log(`\n  📁 Logos saved to: ./logos/`);
  console.log(`  📋 Report saved to: download-report.csv`);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  // Show failed ones clearly
  const failed = report.slice(1).filter(r => r[2] === "failed");
  if (failed.length > 0) {
    console.log("⚠️  These tools had no logo on logo.dev (manual fix needed):");
    failed.forEach(r => console.log(`   • ${r[0]} — ${r[1]}`));
    console.log("\n   For these, try https://www.logo.dev/update to request a logo");
    console.log("   or manually download and place in ./logos/ as toolname.png\n");
  }
}

main().catch(err => {
  console.error("Fatal:", err.message);
  process.exit(1);
});
