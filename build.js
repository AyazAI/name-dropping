// Puts everything into one index.html: node build.js
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSync } from 'esbuild';

const font = (family, file, weight, style, range) => `@font-face{font-family:${family};font-weight:${weight};font-style:${style};src:url(data:font/woff2;base64,${readFileSync(`font/${file}.woff2`, 'base64')}) format("woff2")${range ? `;unicode-range:${range}` : ''}}`;
const css = [
  font('Fredoka', 'fredoka-latin-600-normal', 600, 'normal', 'U+0000-00FF,U+2000-206F'),
  font('Fredoka', 'fredoka-latin-ext-600-normal', 600, 'normal', 'U+0100-02FF,U+1E00-1EFF'),
  font('Rokkitt', 'rokkitt-latin-400-normal', 400, 'normal'),
  font('Rokkitt', 'rokkitt-latin-400-italic', 400, 'italic'),
  font('Rokkitt', 'rokkitt-latin-700-normal', 700, 'normal'),
  readFileSync('src/style.css', 'utf8'),
].join('\n');
const js = buildSync({ entryPoints: ['src/page.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false }).outputFiles[0].text;
const html = readFileSync('src/index.src.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js.replaceAll('</script', '<\\/script'));
writeFileSync('index.html', html);
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB`);
