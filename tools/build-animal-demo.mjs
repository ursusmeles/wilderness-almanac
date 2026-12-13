import { build } from 'vite';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const entry = resolve(root, 'demo/animals/portable-entry.js');
const cssPath = resolve(root, 'src/ui/animal-demo.css');

// Reduce the standalone download without dropping fonts, rules or licenses.
// Store common field names once per table. Optional fields stay on each row.
export function compactDemoRules(source) {
  const tables = Object.entries(source).map(([name, rows]) => {
    if (!Array.isArray(rows)) return [name, rows];
    const keys = Object.keys(rows[0]).filter((key) => rows.every((row) => Object.hasOwn(row, key)));
    const values = rows.map((row) => {
      const extra = Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)));
      const cells = keys.map((key) => row[key]);
      if (Object.keys(extra).length) cells.push(extra);
      return cells;
    });
    return [name, [keys, values]];
  });
  return `const rules = ${JSON.stringify(Object.fromEntries(tables))};
    for (const [name, table] of Object.entries(rules)) {
      if (!Array.isArray(table)) continue;
      const [keys, rows] = table;
      rules[name] = rows.map(row => Object.assign(
        Object.fromEntries(keys.map((key,i) => [key, row[i]])), row[keys.length]
      ));
    }
    export default rules;`;
}

// Computer/file previews may serve the HTML without forwarding /src, /assets
// or module imports. Embed every dependency, including the lazy map renderer,
// so this preview has no server, origin or asset-path requirements.
export async function renderPortableAnimalDemo({ inlineTables } = {}) {
  const ruleFiles = new Map();
  for (const kind of inlineTables
    ? ['monster', 'animal', 'people', 'location', 'item']
    : ['monster', 'animal']) {
    const ext = ['people', 'location', 'item'].includes(kind) ? 'js' : 'json';
    ruleFiles.set(resolve(root, `src/data/${kind}-rules.${ext}`), kind);
  }
  if (inlineTables) ruleFiles.set(resolve(root, 'src/data/monster-site-activities.js'), 'sites');
  const virtual = (kind) => `\0demo-${kind}-rules.js`;
  const css = await readFile(cssPath, 'utf8');
  let embeddedCss = css;
  for (const filename of ['geist-sans.woff2', 'geist-pixel-square.woff2']) {
    const bytes = await readFile(resolve(root, 'public/fonts', filename));
    embeddedCss = embeddedCss.replaceAll(
      `/fonts/${filename}`,
      `data:font/woff2;base64,${bytes.toString('base64')}`,
    );
  }
  const result = await build({
    configFile: false,
    root,
    logLevel: 'silent',
    plugins: [
      {
        name: 'portable-animal-demo',
        enforce: 'pre',
        // Three's static GLSL chunks are long quoted string declarations.
        // Pack their original text alongside the inline tables. Keep all JS
        // executable as ordinary scripts, without eval or external requests.
        transform(code, id) {
          if (!inlineTables || !id.endsWith('/three/build/three.module.js')) return;
          const shaders = (inlineTables.shaders = []);
          return code.replace(
            /^(?:var|const) [\w$]+ = ("(?:[^"\\\n]|\\.){120,}");$/gm,
            (declaration, literal) => {
              const shader = JSON.parse(literal);
              if (!shader.includes('\n') || !/[#;{}]/.test(shader)) return declaration;
              const index = shaders.push(shader) - 1;
              return declaration.replace(literal, '__demoRules.shaders[' + index + ']');
            },
          );
        },
        resolveId(id, importer) {
          if (!importer) return;
          const kind = ruleFiles.get(resolve(dirname(importer), id));
          if (kind) return virtual(kind);
        },
        async load(id) {
          if (id === cssPath) return embeddedCss;
          // This standalone map only uses the synchronous renderer. Keep
          // campaign-only React/Fiber code out of the 1 MB inline preview.
          if (id === resolve(root, 'src/ui/map-view.js'))
            return "export { createMapRenderer } from '../rendering/map-renderer.js';";
          for (const [file, kind] of ruleFiles) {
            if (id !== virtual(kind)) continue;
            if (kind === 'sites') {
              inlineTables.sites = (await import(pathToFileURL(file))).monsterSiteActivities;
              return 'export const monsterSiteActivities = __demoRules.sites;';
            }
            const data = file.endsWith('.js')
              ? (await import(pathToFileURL(file))).default
              : JSON.parse(await readFile(file, 'utf8'));
            if (!inlineTables) return compactDemoRules(data);
            inlineTables[kind] = data;
            return `export default __demoRules.${kind};`;
          }
        },
      },
    ],
    build: {
      write: false,
      copyPublicDir: false,
      target: 'es2020',
      minify: true,
      cssCodeSplit: false,
      modulePreload: false,
      lib: { entry, name: 'AnimalExplorationDemo', formats: ['iife'] },
      rolldownOptions: { output: { codeSplitting: false } },
    },
  });
  const output = Array.isArray(result) ? result.flatMap((bundle) => bundle.output) : result.output;
  const scripts = output.filter((item) => item.type === 'chunk');
  const styles = output.filter((item) => item.type === 'asset' && item.fileName.endsWith('.css'));
  if (
    scripts.length !== 1 ||
    styles.length !== 1 ||
    scripts[0].imports.length ||
    scripts[0].dynamicImports.some((id) => id !== scripts[0].fileName)
  )
    throw new Error(
      `The portable animal demo must contain exactly one self-contained script and stylesheet: ${JSON.stringify(output.map((item) => ({ type: item.type, fileName: item.fileName, imports: item.imports, dynamicImports: item.dynamicImports })))}`,
    );
  const startup = await readFile(resolve(root, 'demo/animals/startup.js'), 'utf8');
  let html = await readFile(resolve(root, 'demo/animals/template.html'), 'utf8');
  const favicon = await readFile(resolve(root, 'public/favicon.svg'));
  html = html.replace(
    'href="/favicon.svg"',
    `href="data:image/svg+xml;base64,${favicon.toString('base64')}"`,
  );
  html = html.replace(
    '<link rel="stylesheet" href="/src/ui/animal-demo.css" />',
    () => `<style>${String(styles[0].source).replace(/<\/style/gi, '<\\/style')}</style>`,
  );
  html = html.replace(
    '<script type="module" src="/src/ui/animal-demo.js"></script>',
    () =>
      `<script>${startup.replace(/<\/script/gi, '<\\/script')}</script><script>${scripts[0].code.replace(/<\/script/gi, '<\\/script')}</script>`,
  );
  const licenses = await Promise.all([
    readFile(resolve(root, 'LICENSE'), 'utf8'),
    readFile(resolve(root, 'public/fonts/OFL.txt'), 'utf8'),
    readFile(resolve(root, 'node_modules/three/LICENSE'), 'utf8'),
  ]);
  html = html.replace(
    '<head>',
    `<head>\n<!-- Bundled application, font and Three.js licenses:\n${licenses.join('\n\n')}\n-->`,
  );
  return html;
}

export async function buildPortableAnimalDemo(
  outputPath = resolve(root, 'dist/animal-exploration-demo.html'),
  { aliasPaths = [] } = {},
) {
  const html = await renderPortableAnimalDemo();
  for (const path of new Set([outputPath, ...aliasPaths])) {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, html);
  }
  return { path: outputPath, bytes: Buffer.byteLength(html) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const previewPath = resolve(root, 'demo/animals/index.html');
  const result = await buildPortableAnimalDemo(process.argv[2] && resolve(process.argv[2]), {
    aliasPaths: [
      previewPath,
      resolve(root, 'dist/animal-exploration-demo.html'),
      resolve(root, 'dist/hex-exploration-demo.html'),
    ],
  });
  console.log(`Portable exploration demo: ${result.path} (${Math.round(result.bytes / 1024)} KiB)`);
  console.log(`Direct-file preview: ${previewPath}`);
}
