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
const manualHash = value => createHash('sha256').update(value).digest('hex').slice(0, 12);
const [manualHTML, manualCSS, fontsCSS, brandCSS, themeJS] = await Promise.all(['docs/index.html', 'docs/manual.css', 'css/fonts.css', 'css/brand-names.css', 'js/theme.js'].map(path => readFile(path, 'utf8')));
const manualLocales = await Promise.all(['zh', 'en', 'de'].map(async language => {
    const body = await readFile(`docs/content.${language}.json`, 'utf8');
    return { language, body, data: JSON.parse(body), filename: `content.${language}-${manualHash(body)}.json` };
}));
const contentPaths = Object.fromEntries(manualLocales.map(locale => [locale.language, locale.filename]));
await Promise.all(manualLocales.map(locale => writeFile(`_site/docs/${locale.filename}`, locale.body)));
const manualBuild = await build({ entryPoints: ['docs/manual.mjs'], bundle: true, minify: true, format: 'esm', outdir: '_site/docs', entryNames: 'manual-[hash]', outExtension: { '.js': '.mjs' }, loader: { '.txt': 'text' }, define: { __MANUAL_CONTENT_PATHS__: JSON.stringify(contentPaths) }, metafile: true });
const manualEntry = Object.entries(manualBuild.metafile.outputs).find(([, output]) => output.entryPoint === 'docs/manual.mjs')[0];
const manualCode = await readFile(manualEntry, 'utf8');
const shellSource = await readFile('docs/manual-shell.mjs', 'utf8');
const languageSource = await readFile('js/language.mjs', 'utf8');
const brandSource = await readFile('js/brand-names.mjs', 'utf8');
const manualVersion = manualHash(manualHTML + manualCSS + manualCode + fontsCSS + brandCSS + themeJS + shellSource + languageSource + brandSource);
const shellLocales = Object.fromEntries(manualLocales.map(({ language, data }) => {
    const chapter = data.chapters.find(chapter => chapter.id === 'overview');
    return [language, {
        title: `SimTradeDesk — ${data.ui.manual}`, intro: `${data.ui.loadingManualHint} ${chapter.intro}`,
        loading: data.ui.loadingManual, slow: data.ui.loadingManualSlow, failure: data.ui.loadFailure, retry: data.ui.retryManual,
        updateAvailable: data.ui.updateAvailable, updateManual: data.ui.updateManual,
        parts: chapter.parts.slice(0, 2).map(({ title, body }) => ({ title, body }))
    }];
}));
const shell = await build({ stdin: { contents: `import { initManualShell } from './docs/manual-shell.mjs'; initManualShell(${JSON.stringify(manualVersion)}, ${JSON.stringify(shellLocales)});`, resolveDir: process.cwd() }, bundle: true, minify: true, format: 'iife', write: false });
const escapeManual = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const fallback = shellLocales.zh;
const fallbackHTML = fallback.parts.map(part => `<article><h2>${escapeManual(part.title)}</h2><p>${escapeManual(part.body)}</p></article>`).join('');
const generatedManualHTML = manualHTML
    .replace('href="manual.css"', `href="manual-${manualHash(manualCSS)}.css"`)
    .replace('src="manual.mjs"', `src="${manualEntry.replace('_site/docs/', '')}"`)
    .replace('href="../css/fonts.css"', `href="../css/fonts.css?v=${manualHash(fontsCSS)}"`)
    .replace('href="../css/brand-names.css"', `href="../css/brand-names.css?v=${manualHash(brandCSS)}"`)
    .replace('src="../js/theme.js"', `src="../js/theme.js?v=${manualHash(themeJS)}"`)
    .replace('<h1 id="fallback-title">SimTradeDesk — User handbook</h1>', () => `<h1 id="fallback-title">${escapeManual(fallback.title)}</h1>`)
    .replace('<p id="fallback-intro">Read the handbook introduction while the interactive controls load.</p>', () => `<p id="fallback-intro">${escapeManual(fallback.intro)}</p>`)
    .replace('<p id="loading-state" role="status">Loading the interactive handbook…</p>', () => `<p id="loading-state" role="status">${escapeManual(fallback.loading)}</p>`)
    .replace('<div id="fallback-content"></div>', () => `<div id="fallback-content">${fallbackHTML}</div>`)
    .replace('>Reload handbook</a>', () => `>${escapeManual(fallback.retry)}</a>`)
    .replace('<!-- MANUAL_BOOTSTRAP -->', () => `<script>${shell.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>`);
await Promise.all([
    writeFile('_site/docs/index.html', generatedManualHTML),
    writeFile(`_site/docs/manual-${manualHash(manualCSS)}.css`, manualCSS),
    writeFile('_site/docs/version.json', JSON.stringify({ version: manualVersion }) + '\n'),
    cp(manualEntry, '_site/docs/manual.mjs')
]);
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
