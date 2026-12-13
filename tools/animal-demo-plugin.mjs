import { renderPortableAnimalDemo } from './build-animal-demo.mjs';

// Serve this isolated demo as one response even in development: shared computer
// previews may not forward Vite's /src, /@vite or dynamically imported assets.
export function animalDemoPlugin() {
  return {
    name: 'portable-animal-demo-preview',
    async generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'demo/animals/index.html',
        source: await renderPortableAnimalDemo(),
      });
    },
    configureServer(server) {
      let pending;
      server.watcher.on('change', () => {
        pending = undefined;
      });
      server.middlewares.use(async (request, response, next) => {
        const pathname = request.url?.split('?')[0];
        if (!['/demo/animals', '/demo/animals/', '/demo/animals/index.html'].includes(pathname))
          return next();
        try {
          pending ??= renderPortableAnimalDemo();
          const html = await pending;
          response.statusCode = 200;
          response.setHeader('Content-Type', 'text/html; charset=utf-8');
          response.setHeader('Cache-Control', 'no-store');
          response.end(request.method === 'HEAD' ? undefined : html);
        } catch (error) {
          pending = undefined;
          next(error);
        }
      });
    },
  };
}
