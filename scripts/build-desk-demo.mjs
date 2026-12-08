import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

await rm('demo/assets', { recursive: true, force: true });
await Promise.all([
    build({ entryPoints: ['demo/src/app.jsx'], bundle: true, minify: true, format: 'esm', splitting: true, jsx: 'automatic', outdir: 'demo/assets', entryNames: 'app', chunkNames: 'chunk-[hash]', assetNames: '[name]-[hash]', loader: { '.ttf': 'file', '.txt': 'text' }, define: { 'process.env.NODE_ENV': '"production"' } }),
    build({ entryPoints: ['node_modules/monaco-editor/esm/vs/editor/editor.worker.js'], bundle: true, minify: true, format: 'esm', outfile: 'demo/assets/editor.worker.js' })
]);
await rm('_site', { recursive: true, force: true });
await mkdir('_site/demo', { recursive: true });
await Promise.all(['css', 'js', 'lang', 'fonts', 'img'].map(path => cp(path, `_site/${path}`, { recursive: true })));
await Promise.all([
    cp('index.html', '_site/index.html'),
    cp('demo/desk.html', '_site/demo/desk.html'),
    cp('demo/style.css', '_site/demo/style.css'),
    cp('demo/assets', '_site/demo/assets', { recursive: true }),
    writeFile('_site/.nojekyll', '')
]);

const homepage = await build({ entryPoints: ['js/main.js'], bundle: true, minify: true, format: 'esm', outdir: '_site/js', entryNames: 'main-[hash]', metafile: true });
const mainAsset = Object.entries(homepage.metafile.outputs).find(([, output]) => output.entryPoint === 'js/main.js')[0].replace('_site/', '');
const html = await readFile('index.html', 'utf8');
await writeFile('_site/index.html', html.replace('src="js/main.js"', `src="${mainAsset}"`));
