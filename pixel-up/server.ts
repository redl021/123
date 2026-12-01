import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function ensureStandaloneHtml(distDir: string): Promise<string> {
  const htmlPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(htmlPath)) {
    const { build } = await import('vite');
    await build();
  }
  return htmlPath;
}

async function startServer() {
  const app = express();
  const distDir = path.resolve(__dirname, 'dist');

  app.get(['/download/pixel-extraction.html', '/pixel-extraction.html'], async (_req, res) => {
    try {
      const htmlPath = await ensureStandaloneHtml(distDir);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="pixel-extraction.html"');
      res.sendFile(htmlPath);
    } catch {
      res.status(500).send('Failed to prepare standalone HTML file.');
    }
  });

  if (isProd) {
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pixel Extraction server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
