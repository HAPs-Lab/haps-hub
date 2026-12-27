/**
 * Build settings shared by the Hub and every app. An app's vite.config.ts is:
 *
 *   import { hapsApp } from '../../core/vite/app';
 *   import pkg from './package.json' with { type: 'json' };
 *   export default hapsApp(pkg, { port: 5175, envDir: '../..' });
 */
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { LOGO } from '../design/logo';
import { offlineFiles } from './offline';

interface AppPackage {
  name: string;
  version: string;
  haps: { path: string };
}

interface AppOptions {
  /** Port on localhost while developing; each app has its own (see README.md). */
  port: number;
  /** Folder of .env.local, from the app's folder. */
  envDir: string;
  /** Extra addresses the app may load images from (for example map tiles). */
  imageSources?: string[];
  /**
   * Name of an app that also opens without a connection and can sit on a phone's home
   * screen. Needs icon-180.png, icon-192.png and icon-512.png in the app's public folder.
   */
  offline?: string;
}

/** The same <head> for every app, and on the built site a content security policy. */
function head(supabaseUrl: string | undefined, building: boolean, imageSources: string[], offline?: string): Plugin {
  // The browser refuses scripts and connections from anywhere else, which protects the
  // stored sign-in if something harmful ever got into a page.
  const policy = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    `img-src 'self' data: ${imageSources.join(' ')}`.trim(),
    `connect-src 'self' ${supabaseUrl ? new URL(supabaseUrl).origin : ''}`.trim(),
    ...(offline ? ["manifest-src 'self'", "worker-src 'self'"] : []),
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');
  const meta = (attrs: Record<string, string>) => ({ tag: 'meta', attrs, injectTo: 'head-prepend' as const });
  return {
    name: 'haps-head',
    transformIndexHtml: () => [
      meta({ charset: 'UTF-8' }),
      ...(building ? [meta({ 'http-equiv': 'Content-Security-Policy', content: policy })] : []),
      meta({ name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' }),
      meta({ name: 'robots', content: 'noindex' }),
      // The Hub has one light theme. "only" keeps browsers from darkening it, and the lock is
      // the Dark Reader extension's own way for a page to opt out.
      meta({ name: 'color-scheme', content: 'only light' }),
      meta({ name: 'darkreader-lock' }),
      meta({ name: 'theme-color', content: '#fefbf4' }),
      { tag: 'link', attrs: { rel: 'icon', href: LOGO }, injectTo: 'head' as const },
      ...(offline && building
        ? [
            { tag: 'link', attrs: { rel: 'manifest', href: 'app.webmanifest' }, injectTo: 'head' as const },
            { tag: 'link', attrs: { rel: 'apple-touch-icon', href: 'icon-180.png' }, injectTo: 'head' as const },
            meta({ name: 'apple-mobile-web-app-capable', content: 'yes' }),
            meta({ name: 'apple-mobile-web-app-title', content: offline }),
          ]
        : []),
    ],
  };
}

/** Built to /haps-hub/<path>/ on GitHub Pages; served from / on its own port while developing. */
export function hapsApp(pkg: AppPackage, { port, envDir, imageSources = [], offline }: AppOptions) {
  return defineConfig(({ command, mode }) => {
    const building = command === 'build';
    const env = loadEnv(mode, envDir, 'VITE_');
    return {
      base: building ? `/haps-hub/${pkg.haps.path ? `${pkg.haps.path}/` : ''}` : '/',
      envDir,
      plugins: [react(), head(env.VITE_SUPABASE_URL, building, imageSources, offline), ...(offline ? [offlineFiles(pkg.name, offline)] : [])],
      define: {
        __APP_NAME__: JSON.stringify(pkg.name),
        __APP_VERSION__: JSON.stringify(pkg.version),
      },
      server: { port, strictPort: true },
      build: { outDir: 'dist', emptyOutDir: true, sourcemap: true },
    };
  });
}
