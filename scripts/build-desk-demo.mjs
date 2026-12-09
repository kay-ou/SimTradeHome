import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

await rm('demo/assets', { recursive: true, force: true });
await Promise.all([
    build({ entryPoints: ['demo/src/app.jsx'], bundle: true, minify: true, format: 'esm', splitting: true, jsx: 'automatic', outdir: 'demo/assets', entryNames: 'app', chunkNames: 'chunk-[hash]', assetNames: '[name]-[hash]', loader: { '.ttf': 'file', '.txt': 'text' }, define: { 'process.env.NODE_ENV': '"production"' } }),
    build({ entryPoints: ['node_modules/monaco-editor/esm/vs/editor/editor.worker.js'], bundle: true, minify: true, format: 'esm', outfile: 'demo/assets/editor.worker.js' })
]);
const deskHtml = await readFile('demo/desk.html', 'utf8');
const deskStyle = await readFile('demo/style.css');
const deskStyleVersion = createHash('sha256').update(deskStyle).digest('hex').slice(0, 12);
const deskVersion = createHash('sha256').update(await readFile('demo/assets/app.js')).update(deskStyle).update(deskHtml).digest('hex').slice(0, 12);
await rm('_site', { recursive: true, force: true });
await mkdir('_site/demo', { recursive: true });
await Promise.all(['css', 'js', 'lang', 'fonts', 'img'].map(path => cp(path, `_site/${path}`, { recursive: true })));
await Promise.all([
    cp('index.html', '_site/index.html'),
    cp('CNAME', '_site/CNAME'),
    writeFile('_site/demo/desk.html', deskHtml.replace(/src="assets\/app\.js(?:\?[^"]*)?"/, `src="assets/app.js?v=${deskVersion}"`).replace(/href="assets\/app\.css(?:\?[^"]*)?"/, `href="assets/app.css?v=${deskVersion}"`).replace(/href="style\.css(?:\?[^"]*)?"/, `href="style.css?v=${deskStyleVersion}"`)),
    cp('demo/style.css', '_site/demo/style.css'),
    cp('demo/assets', '_site/demo/assets', { recursive: true }),
    writeFile('_site/.nojekyll', '')
]);

const homepage = await build({ entryPoints: ['js/main.js'], bundle: true, minify: true, format: 'esm', outdir: '_site/js', entryNames: 'main-[hash]', metafile: true });
const mainAsset = Object.entries(homepage.metafile.outputs).find(([, output]) => output.entryPoint === 'js/main.js')[0].replace('_site/', '');
const html = await readFile('index.html', 'utf8');
const styleVersion = createHash('sha256').update(await readFile('css/styles.css')).digest('hex').slice(0, 12);
await writeFile('_site/index.html', html.replace(/src="js\/main\.js(?:\?[^"]*)?"/, `src="${mainAsset}"`).replace(/href="css\/styles\.css(?:\?[^"]*)?"/, `href="css/styles.css?v=${styleVersion}"`).replace(/data-src="demo\/desk\.html(?:\?[^"]*)?"/, `data-src="demo/desk.html?v=${deskVersion}"`));
