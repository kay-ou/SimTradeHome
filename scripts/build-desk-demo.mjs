import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

await rm('demo/assets', { recursive: true, force: true });
const [workspace] = await Promise.all([
    build({ entryPoints: ['demo/src/app.jsx'], bundle: true, minify: true, format: 'esm', splitting: true, jsx: 'automatic', outdir: 'demo/assets', entryNames: 'app', chunkNames: 'chunk-[hash]', assetNames: '[name]-[hash]', loader: { '.ttf': 'file', '.txt': 'text' }, define: { 'process.env.NODE_ENV': '"production"' }, metafile: true }),
    build({ entryPoints: ['node_modules/monaco-editor/esm/vs/editor/editor.worker.js'], bundle: true, minify: true, format: 'esm', outfile: 'demo/assets/editor.worker.js' })
]);
const entry = Object.keys(workspace.metafile.outputs).find(path => workspace.metafile.outputs[path].entryPoint === 'demo/src/app.jsx');
const preloaded = new Set();
const preloadImports = path => {
    for (const dependency of workspace.metafile.outputs[path].imports) {
        if (dependency.kind !== 'import-statement' || dependency.external || preloaded.has(dependency.path)) continue;
        preloaded.add(dependency.path);
        preloadImports(dependency.path);
    }
};
preloadImports(entry);
const preloads = [...preloaded].map(path => `<link rel="modulepreload" href="${path.replace('demo/', '')}">`).join('\n    ');
const deskHtml = (await readFile('demo/desk.html', 'utf8')).replace('    <script type="module"', `    ${preloads}\n    <script type="module"`);
const deskStyle = await readFile('demo/style.css');
const deskStyleVersion = createHash('sha256').update(deskStyle).digest('hex').slice(0, 12);
const deskVersion = createHash('sha256').update(await readFile('demo/assets/app.js')).update(await readFile('demo/assets/app.css')).update(deskStyle).update(deskHtml).digest('hex').slice(0, 12);
await rm('_site', { recursive: true, force: true });
await mkdir('_site/demo', { recursive: true });
await Promise.all(['css', 'js', 'lang', 'fonts', 'img'].map(path => cp(path, `_site/${path}`, { recursive: true })));
await mkdir('_site/docs', { recursive: true });
await Promise.all(['index.html', 'manual.css', 'content.zh.json', 'content.en.json', 'content.de.json'].map(path => cp(`docs/${path}`, `_site/docs/${path}`)));
await build({ entryPoints: ['docs/manual.mjs'], bundle: true, minify: true, format: 'esm', outfile: '_site/docs/manual.mjs', loader: { '.txt': 'text' } });
await Promise.all([
    cp('index.html', '_site/index.html'),
    cp('CNAME', '_site/CNAME'),
    writeFile('_site/demo/desk.html', deskHtml.replace(/src="assets\/app\.js(?:\?[^"]*)?"/, `src="assets/app.js?v=${deskVersion}"`).replace(/data-href="assets\/app\.css(?:\?[^"]*)?"/, `data-href="assets/app.css?v=${deskVersion}"`).replace(/href="style\.css(?:\?[^"]*)?"/, `href="style.css?v=${deskStyleVersion}"`)),
    cp('demo/style.css', '_site/demo/style.css'),
    cp('demo/assets', '_site/demo/assets', { recursive: true }),
    writeFile('_site/.nojekyll', '')
]);

const homepage = await build({ entryPoints: ['js/main.js'], bundle: true, minify: true, format: 'esm', outdir: '_site/js', entryNames: 'main-[hash]', metafile: true });
const mainAsset = Object.entries(homepage.metafile.outputs).find(([, output]) => output.entryPoint === 'js/main.js')[0].replace('_site/', '');
const html = await readFile('index.html', 'utf8');
const styleVersion = createHash('sha256').update(await readFile('css/styles.css')).digest('hex').slice(0, 12);
await writeFile('_site/index.html', html.replace(/src="js\/main\.js(?:\?[^"]*)?"/, `src="${mainAsset}"`).replace(/href="css\/styles\.css(?:\?[^"]*)?"/, `href="css/styles.css?v=${styleVersion}"`).replace(/data-src="demo\/desk\.html(?:\?[^"]*)?"/, `data-src="demo/desk.html?v=${deskVersion}"`));
