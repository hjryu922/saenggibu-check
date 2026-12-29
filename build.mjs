import fs from 'fs'; import { gzipSync } from 'zlib'; import { createHash } from 'crypto';
const rd = p => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const cm = {}; for (const n of ['Adobe-Korea1-UCS2','KSC-EUC-H','KSC-EUC-V','KSCms-UHC-H','KSCms-UHC-V','KSCms-UHC-HW-H','KSCms-UHC-HW-V','UniKS-UCS2-H','UniKS-UCS2-V','UniKS-UTF16-H','UniKS-UTF16-V']) cm[n] = fs.readFileSync(new URL(`node_modules/pdfjs-dist/cmaps/${n}.bcmap`, import.meta.url)).toString('base64');
const js = ['node_modules/@e965/xlsx/dist/xlsx.full.min.js','node_modules/fflate/umd/index.js','node_modules/pdfjs-dist/legacy/build/pdf.min.js','node_modules/pdfjs-dist/legacy/build/pdf.worker.min.js'].map(rd);
js.push(rd('node_modules/tesseract.js/dist/tesseract.min.js'));
js.push('const CMAP_DATA=' + JSON.stringify(cm) + ';', rd('src/context.js'), rd('src/engine.js'), rd('src/rules.js'), rd('src/hwp.js'), rd('src/grid.js'), rd('src/layout.js'), rd('src/checklist.js'), rd('src/must.js'), rd('src/report.js'), rd('src/app.js'));
const safe = js.map(s => s.replace(/\r\n?/g, '\n').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--').replace(/\/\/# sourceMappingURL.*/g, ''));
const hashes = safe.map(s => `'sha256-${createHash('sha256').update(s).digest('base64')}'`).join(' ');
const csp = `default-src 'none'; script-src ${hashes} 'wasm-unsafe-eval'; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; connect-src https://dapi.kakao.com https://www.googleapis.com; form-action 'none'; base-uri 'none'`;
const bin = p => fs.readFileSync(new URL(p, import.meta.url)), gz = b => gzipSync(b, { level: 9 }).toString('base64');
const data = { 'ocr-core': gz(bin('node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js')), 'ocr-worker': gz(bin('node_modules/tesseract.js/dist/worker.min.js')), 'ocr-kor': bin('node_modules/@tesseract.js-data/kor/4.0.0_best_int/kor.traineddata.gz').toString('base64') };
// 버전 차수 = 수정 내역의 개수. 앱을 고칠 때마다 src/changes.json 끝에 한 줄을 더한다
const log = JSON.parse(rd('src/changes.json')), esc = x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const out = rd('src/app.html').replace('<!--VER-->', () => `${log.length}차 버전 (${log.at(-1)[0]} 수정)`).replace('<!--CHANGES-->', () => log.map(([d, t], i) => `<li><b>${i + 1}차</b> ${d} ${esc(t)}</li>`).reverse().join('')).replace('<!--CSP-->', () => `<meta http-equiv="Content-Security-Policy" content="${csp}">`).replace('<!--LICENSES-->', () => ['node_modules/pdfjs-dist/LICENSE', 'node_modules/pdfjs-dist/cmaps/LICENSE', 'node_modules/fflate/LICENSE'].map(rd).join('\n\n').replace(/&/g, '&amp;').replace(/</g, '&lt;')).replace('<!--SCRIPTS-->', () => Object.entries(data).map(([k, v]) => `<script type="text/plain" id="${k}">${v}</script>`).join('\n') + safe.map(s => `<script>${s}</script>`).join('\n'));
fs.mkdirSync(new URL('dist/', import.meta.url), { recursive: true }); fs.writeFileSync(new URL('dist/생기부_자체점검.html', import.meta.url), out); console.log((out.length / 1e6).toFixed(1) + 'MB');
