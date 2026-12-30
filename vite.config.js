import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function localAssistantApiPlugin() {
  return {
    name: 'vlt-local-assistant-api',
    configureServer(server) {
      server.middlewares.use('/api/assistant', async (req, res, next) => {
        if (!req.url || req.url.split('?')[0] !== '/') {
          next();
          return;
        }
        try {
          const { default: handler } = await import('./api/assistant.js');
          await handler(req, res);
        } catch (err) {
          console.error('[local-assistant-api]', { name: err?.name || 'Error' });
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Internal server error.' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY) {
    process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
  }

  return {
    plugins: [react(), tailwindcss(), localAssistantApiPlugin()],
  };
});
