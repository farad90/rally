#!/usr/bin/env node
/**
 * Route-registry regression guard (Stage 8.6 item 1).
 *
 * expo-router auto-discovers every file under a directory whose own
 * `_layout.tsx` renders a bare `<Stack />`/`<Tabs />` with no explicit
 * `.Screen` children — but the moment a layout lists explicit `.Screen`
 * entries (root `_layout.tsx` does, for `Stack.Protected` gating), any
 * file it forgets to list becomes an unreachable route with zero warning
 * at build time. That's exactly how `/login-password` went missing.
 *
 * This walks app/, and for every directory whose `_layout.tsx` uses
 * explicit `.Screen` registration, checks that every screen file it owns
 * (recursing through child directories that have no `_layout.tsx` of
 * their own, which expo-router lets you register by full relative path)
 * is actually named in that layout's source.
 */
const fs = require('fs');
const path = require('path');

const APP_DIR = path.join(__dirname, '..', 'app');
const SKIP_FILES = new Set(['_layout.tsx']);
const IS_ROUTE_FILE = (name) => /\.(tsx|ts)$/.test(name) && !name.startsWith('+') && !SKIP_FILES.has(name);

function stripExt(name) {
  return name.replace(/\.(tsx|ts)$/, '');
}

// Collects the set of route names a given layout directory is responsible
// for registering, flattening through any child directory that has no
// `_layout.tsx` of its own (those are registered by full relative path in
// the owning layout, not as a standalone group).
function collectRequiredNames(dir, relPrefix) {
  const names = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const childDir = path.join(dir, entry.name);
      const hasOwnLayout = fs.existsSync(path.join(childDir, '_layout.tsx'));
      if (hasOwnLayout) {
        names.push(relPrefix + entry.name);
      } else {
        names.push(...collectRequiredNames(childDir, relPrefix + entry.name + '/'));
      }
    } else if (IS_ROUTE_FILE(entry.name)) {
      names.push(relPrefix + stripExt(entry.name));
    }
  }
  return names;
}

function registeredNamesInLayout(layoutPath) {
  const src = fs.readFileSync(layoutPath, 'utf8');
  const names = new Set();
  const re = /\.Screen\s[^>]*?\bname=["']([^"']+)["']/gs;
  let m;
  while ((m = re.exec(src))) names.add(m[1]);
  return names;
}

// Every directory (including app/ itself) that owns an explicit-registration layout.
function findLayoutDirs(dir) {
  const result = [];
  const layout = path.join(dir, '_layout.tsx');
  if (fs.existsSync(layout)) result.push(dir);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) result.push(...findLayoutDirs(path.join(dir, entry.name)));
  }
  return result;
}

let problems = [];

for (const dir of findLayoutDirs(APP_DIR)) {
  const layoutPath = path.join(dir, '_layout.tsx');
  const registered = registeredNamesInLayout(layoutPath);
  if (registered.size === 0) continue; // bare `<Stack />`/`<Tabs />` — auto-discovery, nothing to check

  const required = collectRequiredNames(dir, '');
  const relLayout = path.relative(APP_DIR, layoutPath);
  for (const name of required) {
    if (!registered.has(name)) {
      problems.push(`${relLayout}: missing Screen registration for "${name}"`);
    }
  }
}

if (problems.length) {
  console.error('Route registry check failed — screen file(s) exist with no registered route:\n');
  for (const p of problems) console.error('  ' + p);
  console.error('\nEvery screen under app/ must be reachable: either its directory\'s _layout.tsx');
  console.error('renders a bare <Stack/>/<Tabs/> (auto-discovery), or it is explicitly listed.');
  process.exit(1);
} else {
  console.log('Route registry check passed — every screen file has a registered route.');
}
