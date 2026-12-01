import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Packages built CSS and JS into a single standalone dist/index.html
      // that runs directly via file:// or any static host.
      {
        name: 'inline-singlefile-html',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const htmlPath = path.resolve(distDir, 'index.html');
          if (!fs.existsSync(htmlPath)) {
            return;
          }

          let html = fs.readFileSync(htmlPath, 'utf-8');
          const inlinedAssets: string[] = [];

          // Inline stylesheets
          html = html.replace(
            /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
            (tag, href: string) => {
              const relPath = href.replace(/^\/+/, '');
              const assetPath = path.resolve(distDir, relPath);
              if (!fs.existsSync(assetPath)) return tag;
              const css = fs.readFileSync(assetPath, 'utf-8');
              inlinedAssets.push(assetPath);
              return `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`;
            },
          );

          // Remove modulepreload tags pointing to local assets
          html = html.replace(
            /<link\b[^>]*rel=["']modulepreload["'][^>]*href=["']\/?assets\/[^"']+["'][^>]*>\s*/gi,
            '',
          );

          // Inline bundled JS scripts as IIFE before </body> for full file:// support
          const inlinedScripts: string[] = [];
          html = html.replace(
            /<script\b[^>]*src=["']([^"']+)["'][^>]*><\/script>\s*/gi,
            (tag, src: string) => {
              if (/^https?:\/\//i.test(src)) return tag;
              const relPath = src.replace(/^\/+/, '');
              const assetPath = path.resolve(distDir, relPath);
              if (!fs.existsSync(assetPath)) return tag;
              const rawJs = fs.readFileSync(assetPath, 'utf-8');
              inlinedAssets.push(assetPath);
              const transformed = esbuild.transformSync(rawJs, {
                format: 'iife',
                legalComments: 'none',
              });
              const safeJs = transformed.code.replace(/<\/script/gi, '<\\/script');
              inlinedScripts.push(`<script>${safeJs}</script>`);
              return '';
            },
          );

          if (inlinedScripts.length > 0) {
            const bodyCloseIdx = html.lastIndexOf('</body>');
            const scriptBlock = `${inlinedScripts.join('\n')}\n  `;
            if (bodyCloseIdx !== -1) {
              html = html.slice(0, bodyCloseIdx) + scriptBlock + html.slice(bodyCloseIdx);
            } else {
              html += `\n${scriptBlock}`;
            }
          }

          fs.writeFileSync(htmlPath, html, 'utf-8');

          for (const assetPath of inlinedAssets) {
            if (fs.existsSync(assetPath)) {
              fs.unlinkSync(assetPath);
            }
          }
          const assetsDir = path.resolve(distDir, 'assets');
          if (fs.existsSync(assetsDir) && fs.readdirSync(assetsDir).length === 0) {
            fs.rmdirSync(assetsDir);
          }
        },
      },
    ],
    build: {
      cssCodeSplit: false,
      assetsInlineLimit: 100_000_000,
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
