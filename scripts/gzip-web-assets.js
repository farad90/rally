// Roadmap V2 — PWA production optimization. Liara's static-platform
// server gzips text/html by default (confirmed live: `curl -H
// "Accept-Encoding: gzip" .../` returned Content-Encoding: gzip) but NOT
// application/javascript (confirmed live: the same check against the main
// JS bundle came back uncompressed, full 3.36MB). Rather than guess at a
// custom liara_nginx.conf's exact directives, this pre-compresses every
// JS/CSS/JSON/SVG file as a `.gz` sibling — nginx's own `gzip_static`
// module (a standard, common default) serves the sibling automatically
// when present, whether or not on-the-fly gzip is enabled for that MIME
// type. Verified after deploy, not assumed — see CLAUDE.md's write-up.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..', 'dist-web');
const COMPRESSIBLE = new Set(['.js', '.css', '.json', '.svg', '.html']);

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (COMPRESSIBLE.has(path.extname(entry.name))) {
      const buf = fs.readFileSync(full);
      const gz = zlib.gzipSync(buf, { level: 9 });
      fs.writeFileSync(full + '.gz', gz);
    }
  }
}

walk(ROOT);
console.log('Pre-compressed static assets for gzip_static.');
