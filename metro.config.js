const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Stage 8 deliverable 6 — the default resolver.platforms is ['ios',
// 'android'] only; without 'web' explicitly listed, Metro's platform-file
// resolution (.ios.*/.android.*/.native.*) doesn't know to treat "web" as
// its own platform bucket, and ends up mis-resolving .native.ts files
// (meant only for ios/android) into web bundles instead of their .ts/
// .web.ts counterparts — the actual root cause of the Mini App's web
// build silently failing to render (confirmed via `npx expo start --web`,
// which throws "Unable to resolve ReactDevToolsSettingsManager" from a
// react-native-internals file that should never reach a web bundle).
config.resolver.platforms = [...config.resolver.platforms, 'web'];

// Stage 8 deliverable 6 — zustand's package.json `exports` map has no
// "browser" condition for its `./middleware` subpath (only "react-native",
// "import", "default"), so Metro's web condition list (["browser"]) falls
// through to "import" (Metro apparently prioritizes it as a baseline for
// `import`-statement call sites regardless of platform conditions), which
// resolves to zustand's ESM build (`esm/middleware.mjs`). That file
// contains a real, un-transformed `import.meta.env` reference (a Vite-only
// dev-mode check) — Metro doesn't support `import.meta` and emits it
// as-is into a classic (non-module) <script> tag, which throws
// `SyntaxError: Cannot use 'import.meta' outside a module` at PARSE time,
// before any app code runs at all (confirmed directly: fetching the
// bundle and eval()-ing it in a browser reproduces this exact error; the
// browser's own console never surfaces it for an externally-loaded
// <script src>, which is why the page was silently blank with zero
// console output). Node's own require.resolve('zustand/middleware')
// correctly picks the CJS build with no import.meta — force Metro to do
// the same for every zustand subpath, sidestepping the exports-map
// condition mismatch entirely rather than fighting Metro's
// unstable_conditionNames resolution order.
const path = require('path');
const originalResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'zustand' || moduleName.startsWith('zustand/')) {
    const resolved = require.resolve(moduleName, {
      paths: [path.join(__dirname, 'node_modules')],
    });
    return { type: 'sourceFile', filePath: resolved };
  }
  return originalResolveRequest
    ? originalResolveRequest(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
