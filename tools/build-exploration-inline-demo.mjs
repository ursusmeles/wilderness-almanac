import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { renderPortableAnimalDemo } from './build-animal-demo.mjs';

// The conversational preview accepts a fragment with executable scripts,
// whereas a downloadable HTML attachment may be shown as static content.
export async function renderInlineExplorationDemo() {
  // Compress only static data. The renderer and application stay ordinary
  // scripts and the downloadable version still starts synchronously.
  const inlineTables = {};
  const html = await renderPortableAnimalDemo({ inlineTables });
  const rootId = 'wilderness-exploration-inline';
  const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const license = html.match(/<!-- Bundled[\s\S]*?-->/)[0];
  // Keep the full notices with the compressed tables and expose them in
  // the inline UI. The file download retains its original license comment.
  inlineTables.licenses = license.slice(4, -3).trim();
  const packed = gzipSync(JSON.stringify(inlineTables), { level: 9 }).toString('base64');
  let body = html.match(/<body>([\s\S]*?)<\/body>/)[1];
  body = body.replace(
    '</main>',
    '<details><summary>AGPLv3, font and Three.js licenses</summary><pre id="demo-licenses" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:24em;overflow:auto"></pre></details></main>',
  );
  body = body.replace('<main>', `<main id="${rootId}">`);
  body = body.replace(
    /<p id="hp-loading">[\s\S]*?<\/p>/,
    '<p id="hp-loading">Preparing the test map…</p>',
  );
  body = body.replace(/<script>([\s\S]*?)<\/script>/g, (_, code) => {
    const scoped = code
      .replaceAll('document.body', '__demoRoot')
      .replace(/document\.getElementById\(([^)]+)\)/g, '__demoElement($1)')
      .replaceAll(
        'Startup did not finish. Download the file and open it in Chrome or Firefox.',
        'Startup did not finish. Reload this preview.',
      );
    const script = scoped.includes('__demoRules')
      ? `
      return __demoRoot.demoReady = (async () => {
        const bytes = Uint8Array.from(atob("${packed}"), c => c.charCodeAt(0));
        const stream = new Response(bytes).body.pipeThrough(new DecompressionStream("gzip"));
        const __demoRules = await new Response(stream).json();
        __demoElement('demo-licenses').textContent=__demoRules.licenses;
        ${scoped}
      })();`
      : scoped;
    return `<script>(function(){var __demoRoot=document.getElementById("${rootId}");function __demoElement(id){return __demoRoot.querySelector('[id="'+id+'"]');}\n${script}\n})();</script>`;
  });
  const css = style.replace(/\bbody\{/g, `#${rootId}{`);
  const state = await readFile(new URL('../demo/animals/inline-state.js', import.meta.url), 'utf8');
  return `<style>${css}\n#${rootId}{max-width:100%;padding-top:48px;}#${rootId} #animal-map{height:440px;min-height:330px;max-height:580px;}#${rootId} .inspector{max-height:none;overflow:visible;}@media(max-width:760px){#${rootId} #animal-map{height:360px;}}</style>\n${body}\n<script>document.getElementById("${rootId}").demoReady.then(() => {\n${state}\n});</script>`;
}

export async function buildInlineExplorationDemo(outputPath) {
  const fragment = await renderInlineExplorationDemo();
  if (Buffer.byteLength(fragment) > 1_000_000)
    throw new Error('The inline exploration preview exceeds its 1 MB limit.');
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, fragment);
  return { path: outputPath, bytes: Buffer.byteLength(fragment) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (!process.argv[2]) throw new Error('Supply an output path for the inline preview.');
  const result = await buildInlineExplorationDemo(resolve(process.argv[2]));
  console.log(`Inline exploration preview: ${result.path} (${result.bytes} bytes)`);
}
