{
/* ===== Bambú: estudio diario de chino e inglés ===== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY = 'ritmo-v1';
const DAY = 864e5;
const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };
const startOfToday = () => { const d = new Date(); d.setHours(0,0,0,0); return d.getTime(); };

const LEVELS = {
  zh: [['1-3','HSK 1-3 (repaso)'],['4','HSK 4'],['5','HSK 5'],['6','HSK 6'],['mia','Mi lista']],
  en: [['NAWL','Académico TOEFL (NAWL)'],['B2','B2 alto (expresiones y phrasal verbs)'],['C1','C1 (académico / TOEFL)'],['mia','Mi lista']]
};
const DEF = {
  v: 1, setup: false, lang: 'zh',
  tracks: { zh: { on: true, level: '1-3', day: 1, per: 70 }, en: { on: true, level: 'NAWL', day: 1, per: 15 } },
  exam: { zh: 'HSK 4', en: 'TOEFL iBT' },
  srs: {}, notes: {}, mn: {}, mean: {}, log: {}, custom: { zh: [], en: [] }, myPer: 5, myToday: {}, tones: {}, best: {}, gram: {}, theme: 'auto', cele: '', recall: true,
  ai: { provider: 'groq', ollamaUrl: 'http://localhost:11434', ollamaModel: 'qwen2.5:7b', groqKey: '', groqModel: 'openai/gpt-oss-120b', geminiKey: '', geminiModel: 'gemini-2.5-flash' },
  voice: { rate: 0.9, engine: 'auto', zhV: '', enV: '', gVoice: 'Kore', gModel: 'gemini-2.5-flash-preview-tts' }, t: 0
};
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { S = null; }
S = Object.assign(structuredClone(DEF), S || {});
for (const k of ['tracks','ai','voice','exam','custom','tones','best','mn','mean']) S[k] = Object.assign(structuredClone(DEF[k]), S[k] || {});
S.tracks.zh = Object.assign({}, DEF.tracks.zh, S.tracks.zh); S.tracks.en = Object.assign({}, DEF.tracks.en, S.tracks.en);
/* Groq apagó Llama 3.x, Llama 4, Qwen3 y Kimi en 2026: pasar al modelo actual */
const GROQ_DEF = 'openai/gpt-oss-120b', GROQ_OLD = /^(llama-3|llama3-|mixtral|gemma|deepseek|meta-llama\/llama-4|qwen\/qwen3-32b|qwen\/qwen3\.6|moonshotai\/kimi-k2-instruct|groq\/compound)/i;
if (!S.ai.groqModel || GROQ_OLD.test(S.ai.groqModel)) S.ai.groqModel = GROQ_DEF;
/* Paso 0: empezar por el repaso de HSK 1-3 si aún no se empezó HSK 4 */
if (!S.m13) { const z0 = S.tracks.zh; if (z0.level === '4' && z0.day === 1 && !Object.keys(S.srs || {}).some(k => k.startsWith('zh|4|'))) { z0.level = '1-3'; z0.per = 70; } S.m13 = 1; }
/* Inglés: empezar por la lista académica NAWL si aún no se empezó B2 */
if (!S.mnawl) { const e0 = S.tracks.en; if (e0.level === 'B2' && e0.day === 1 && !Object.keys(S.srs || {}).some(k => k.startsWith('en|B2|'))) { e0.level = 'NAWL'; e0.per = 15; } S.mnawl = 1; }

let saveT;
function save() {
  S.t = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  clearTimeout(saveT); saveT = setTimeout(cloudSave, 1500);
}
function logAdd(k, n = 1) { const d = todayKey(); S.log[d] = S.log[d] || {}; S.log[d][k] = (S.log[d][k] || 0) + n; save(); }
function act(k) { const l = S.log[k]; return l ? (l.n||0)+(l.r||0)+(l.s||0)+(l.p||0)+(l.t||0)+(l.g||0) : 0; }
function bestStreak() { const ks = Object.keys(S.log).filter(k => act(k) > 0).sort(); let best = 0, cur = 0, prev = null; for (const k of ks) { const d = new Date(k + 'T12:00'); cur = prev && Math.round((d - prev) / DAY) === 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = d; } return best; }
function today() { return S.log[todayKey()] || {}; }
function streak() {
  let n = 0, d = new Date(); d.setHours(12);
  const has = k => act(k) > 0;
  const key = x => x.getFullYear() + '-' + String(x.getMonth()+1).padStart(2,'0') + '-' + String(x.getDate()).padStart(2,'0');
  if (!has(key(d))) d = new Date(d - DAY);
  while (has(key(d))) { n++; d = new Date(d - DAY); }
  return n;
}
let toastT;
function toast(m, ms = 3200) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, ms); }

/* ===== Datos ===== */
function list(lang, level) { if (level === 'mia') return S.custom[lang] || []; if (/^b\d-\d\d$/.test(level || '')) return (window.HSKBOOK && HSKBOOK.L[level]) || []; return (window.WORDS && WORDS[lang] && WORDS[lang][level]) || []; }
function idOf(lang, level, i) { return lang + '|' + level + '|' + i; }
function wordById(id) { const [lang, level, i] = id.split('|'); const r = list(lang, level)[+i]; return r && r[0] ? mk(lang, level, +i, r) : null; }
function mk(lang, level, i, r) { const id = idOf(lang, level, i), ov = S.mean && S.mean[id]; return lang === 'zh' ? { id, lang, level, i, h: r[0], py: r[1] || '', m: ov || r[2] || '', s: r[3] || '', st: r[4] || '' } : { id, lang, level, i, h: r[0], py: '', m: ov || r[1] || '', s: r[2] || '', st: r[3] || '' }; }
function maxDay(lang) { const t = S.tracks[lang]; if (isBookLv(t.level)) return 1; return Math.max(1, Math.ceil(list(lang, t.level).filter(r => r && r[0]).length / t.per)); }
function dayWords(lang, day) {
  const t = S.tracks[lang], L = list(lang, t.level), d = day || t.day;
  if (lang === 'zh' && isBookLv(t.level)) return lessonWords(t.level);
  const out = []; if (t.level === 'mia') { const ok = L.map((r, i) => r && r[0] ? i : -1).filter(i => i >= 0); ok.slice((d - 1) * t.per, d * t.per).forEach(i => out.push(mk(lang, t.level, i, L[i]))); return out; }
  for (let i = (d - 1) * t.per; i < Math.min(L.length, d * t.per); i++) out.push(mk(lang, t.level, i, L[i]));
  return out;
}
function levelName(lang, lv) { if (isBookLv(lv)) return lessonName(lv); return (LEVELS[lang].find(x => x[0] === lv) || [lv, lv])[1]; }

/* ===== Pinyin ===== */
const MARKS = {'ā':['a',1],'á':['a',2],'ǎ':['a',3],'à':['a',4],'ē':['e',1],'é':['e',2],'ě':['e',3],'è':['e',4],'ī':['i',1],'í':['i',2],'ǐ':['i',3],'ì':['i',4],'ō':['o',1],'ó':['o',2],'ǒ':['o',3],'ò':['o',4],'ū':['u',1],'ú':['u',2],'ǔ':['u',3],'ù':['u',4],'ǖ':['v',1],'ǘ':['v',2],'ǚ':['v',3],'ǜ':['v',4],'ü':['v',0]};
function sylInfo(s) { let tone = 5, base = ''; for (const ch of s.toLowerCase()) { const m = MARKS[ch]; if (m) { base += m[0]; if (m[1]) tone = m[1]; } else base += ch; } return { base, tone }; }
function pyHTML(py) { return '<span class="py">' + py.split(/\s+/).filter(Boolean).map(s => '<span class="t' + sylInfo(s).tone + '">' + esc(s) + '</span>').join(' ') + '</span>'; }
/* Reparte el pinyin sobre los caracteres. Con el erhua (玩儿 = wánr) una sílaba cubre dos caracteres: 玩 lleva wán y 儿 lleva r */
function sylAlign(hans, py) {
  const syl = String(py || '').split(/\s+/).filter(Boolean);
  if (!syl.length) return null;
  if (hans.length === syl.length) return syl;
  const out = []; let k = 0;
  for (let j = 0; j < hans.length; j++) {
    const prev = out[out.length - 1];
    if (hans[j] === '儿' && prev && /r$/i.test(prev) && !/^[eēéěè]r$/i.test(prev) && syl.length - k < hans.length - j) { out[out.length - 1] = prev.slice(0, -1); out.push('r'); continue; }
    if (k >= syl.length) return null; out.push(syl[k++]);
  }
  return k === syl.length ? out : null;
}
function rubyHTML(h, py, hl) {
  const ch = [...String(h || '')], syl = sylAlign(ch.filter(isHan), py);
  if (!syl) return null;
  let i0 = -1, i1 = -1; if (hl) { const k = findIn(h, hl, 'zh'); if (k >= 0) { i0 = [...h.slice(0, k)].length; i1 = i0 + [...hl].length; } }
  let k = 0, out = '';
  ch.forEach((c, i) => { if (i === i0) out += '<mark>'; out += isHan(c) ? `<ruby>${esc(c)}<rt class="t${sylInfo(syl[k]).tone}">${esc(syl[k++])}</rt></ruby>` : esc(c); if (i === i1 - 1) out += '</mark>'; });
  return '<span class="rb">' + out + '</span>';
}
function zhBlock(h, py, hcls, hsty, pcls, psty) { const r = rubyHTML(h, py); return r ? `<div class="${hcls} hz" style="${hsty || ''}">${r}</div>` : `<div class="${hcls} hz" style="${hsty || ''}">${esc(h)}</div><div class="${pcls || ''}" style="${psty || ''}">${pyHTML(py || '')}</div>`; }
function pyNum(py) { return py.split(/\s+/).filter(Boolean).map(s => { const i = sylInfo(s); return i.base.replace(/[^a-zv]/g, '') + (i.tone === 5 ? '' : i.tone); }).join(''); }
function normPyInput(s) {
  s = s.toLowerCase().replace(/u:/g, 'v').replace(/ü/g, 'v');
  let out = ''; for (const w of s.split(/[\s']+/).filter(Boolean)) { const i = sylInfo(w); const hasMark = [...w].some(c => MARKS[c] && MARKS[c][1]); out += hasMark ? i.base.replace(/[^a-zv]/g,'') + (i.tone === 5 ? '' : i.tone) : w.replace(/[^a-zv0-9]/g, ''); }
  return out.replace(/5/g, '');
}
const isHan = c => /[一-鿿]/.test(c);

/* ===== Recordar escribiendo (recuerdo activo, como Anki "type in the answer" y Skritter) ===== */
const deacc = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
function lev(a, b) { const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 9; const d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
const normEn = s => String(s || '').toLowerCase().replace(/[’`]/g, "'").replace(/\(.*?\)/g, ' ').replace(/[.!?¡¿"]+/g, ' ').replace(/^\s*to\s+/, '').replace(/\s+/g, ' ').trim();
/* Pinyin a letras + tonos, con tildes o números, con o sin espacios: bāngzhù = bang1 zhu4 */
function pyParts(s) { let base = '', tones = ''; for (const ch of String(s).toLowerCase().replace(/u:/g, 'v')) { const m = MARKS[ch]; if (m) { base += m[0]; if (m[1]) tones += m[1]; } else if (/[1-4]/.test(ch)) tones += ch; else if (/[a-zv]/.test(ch)) base += ch; } return { base, tones }; }
/* La palabra: 'ok', 'casi' (pinyin sin los tonos justos, o una letra mal en inglés) o 'no' */
function checkWord(w, a) {
  a = String(a || '').trim(); if (!a) return 'no';
  if (w.lang === 'zh') {
    const han = a.replace(/[^一-鿿]/g, '');
    if (han) return han === String(w.h).replace(/[^一-鿿]/g, '') ? 'ok' : 'no';
    const want = pyParts(w.py || ''), got = pyParts(a); if (!want.base) return 'no';
    if (got.base !== want.base) return 'no';
    return got.tones === want.tones ? 'ok' : 'casi';
  }
  const x = normEn(a), opts = String(w.h).split(/\s*[\/,;]\s*/).map(normEn).filter(Boolean);
  if (opts.includes(x)) return 'ok';
  return x.length >= 5 && opts.some(o => lev(o, x) === 1) ? 'casi' : 'no';
}
const MSTOP = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'lo', 'de', 'del', 'a', 'an', 'the', 'to', 'se', 'sth', 'sb', 'algo', 'alguien', 'etc', 'something', 'someone']);
const normM = s => deacc(s).toLowerCase().replace(/\(.*?\)|（.*?）|\[.*?\]/g, ' ').replace(/[^a-z0-9\s'-]/g, ' ').split(/\s+/).filter(t => t && !MSTOP.has(t)).join(' ');
function meanParts(w) {
  let src = String(w.m || '');
  if (w.lang === 'zh') { const c = cedGet(w.h); if (c) src += ';' + c.map(r => r[1]).join(';'); }
  return [...new Set(src.split(/[;,\/|、，；]|\s+o\s+|\s+or\s+/).map(normM).filter(Boolean))];
}
/* El significado: 'ok' si coincide con alguno (español o inglés); si no, 'duda' y tú decides */
function checkMeaning(w, a) {
  const x = normM(a); if (!x) return 'duda';
  for (const p of meanParts(w)) {
    if (p === x) return 'ok';
    if (x.length >= 4 && (' ' + p + ' ').includes(' ' + x + ' ')) return 'ok';
    if (p.length >= 4 && (' ' + x + ' ').includes(' ' + p + ' ')) return 'ok';
    if (x.length >= 5 && lev(p, x) === 1) return 'ok';
  }
  return 'duda';
}
const recallOn = () => S.recall !== false;
/* Si escribiste otra palabra real, decir cuál era (como Pleco y HelloChinese) */
function confusedWith(w, typed) {
  typed = String(typed || '').trim(); if (!typed) return null;
  if (w.lang === 'zh') { const h = typed.replace(/[^一-鿿]/g, ''); if (!h || h === w.h) return null; const b = bundledZh().get(h); if (b && b.m) return { h, py: b.py, m: b.m }; const c = cedGet(h); return c ? { h, py: c[0][0], m: c[0][1] } : null; }
  const k = enKey(typed); if (!k || k === enKey(w.h)) return null; const b = bundledEn().get(k); return b ? { h: typed, py: '', m: b.m } : null;
}
function confHTML(w, o) { return o ? `<div class="conf" style="text-align:left;max-width:640px;margin:10px auto 0;padding:10px 12px;border:1px dashed var(--line);border-radius:12px"><p class="small" style="margin:0 0 6px">Escribiste <b class="${w.lang === 'zh' ? 'hz' : ''}">${esc(o.h)}</b>${o.py ? ' (' + esc(o.py) + ')' : ''}, que es otra palabra: ${esc(o.m)}.</p><button class="btn sm" data-diff>${ic('spark')}¿Cuál es la diferencia?</button><div class="ai" data-diffout></div></div>` : ''; }
function bindConf(root, w, o) { const b = root && root.querySelector('[data-diff]'); if (b && o) b.onclick = e => aiInto(root.querySelector('[data-diffout]'), [{ role: 'user', content: `Explica en pocas líneas la diferencia entre ${w.lang === 'zh' ? `${w.h} (${w.py}) y ${o.h} (${o.py})` : `"${w.h}" y "${o.h}"`}: qué significa cada una, cuándo se usa, un ejemplo de cada una con traducción${w.lang === 'zh' ? ' y pinyin' : ''}, y un truco para no confundirlas.` }], e.currentTarget); }
/* Palabras que se te resisten: las que fallaste 4 veces o más (Anki las llama "leeches") */
const LEECH = 4;
const isLeech = id => S.srs[id] && S.srs[id].l >= LEECH;
const rcDone = {};
function recallDlg(w, done) {
  const L = w.lang, noMean = () => /buscar en pleco/i.test(w.m) && !cedGet(w.h);
  let step = 'word', res = null, typed = '', fails = 0;
  if (L === 'zh') loadDict(w.h).catch(() => {});
  const finish = () => { rcDone[w.id] = true; $('#dlg').close(); done(fails > 0); };
  const ansW = () => L === 'zh' ? zhBlock(w.h, w.py, '', 'font-size:48px;line-height:1.1;text-align:center', '', 'font-size:22px;text-align:center') : `<div style="font-size:30px;font-weight:800;text-align:center">${esc(w.h)}</div>`;
  const draw = () => {
    const isW = step === 'word', two = !noMean();
    const title = isW ? (L === 'zh' ? 'Escribe la palabra sin verla' : 'Escribe la palabra en inglés') : 'Escribe qué significa';
    let body = '';
    if (isW) body = `<p style="font-size:22px;font-weight:700;margin:14px 0 6px;text-align:center">${esc(w.m)}</p>${w.s ? ctxHTML(w, 'cloze') + (w.st ? `<p class="small mute" style="text-align:center;margin:4px 0 0">${esc(w.st)}</p>` : '') : ''}`;
    else body = (L === 'zh' ? `<div class="bigh hz" style="text-align:center">${esc(w.h)}</div>` : `<div class="bigen" style="text-align:center;margin:18px 0 8px">${esc(w.h)}</div>`);
    let fb = '', btns = '';
    if (!res) {
      body += `<input type="text" id="rcIn" autocomplete="off" autocapitalize="off" spellcheck="false" style="text-align:center;font-size:20px;margin-top:12px" placeholder="${isW ? (L === 'zh' ? '汉字 o pinyin con tonos: ban4 o bàn' : 'English') : 'En español o en inglés'}">`;
      btns = `<button class="btn" id="rcHint">${ic('vol')}${isW ? 'Pista: escuchar' : 'Escuchar'}</button><span class="sp"></span><button class="btn pri" id="rcGo">Comprobar</button>`;
    } else if (isW) {
      fb = `<p style="text-align:center;margin:12px 0 4px"><b style="color:${res === 'no' ? 'var(--bad)' : 'var(--jade)'}">${res === 'ok' ? '¡Bien!' : res === 'casi' ? (L === 'zh' ? 'Casi: revisa los tonos.' : 'Casi: revisa cómo se escribe.') : 'No era esa.'}</b> <span class="mute">Escribiste: ${esc(typed)}</span></p>${ansW()}${res === 'no' ? confHTML(w, confusedWith(w, typed)) : ''}`;
      btns = res === 'no' ? `<span class="sp"></span><button class="btn pri" id="rcAgain">Intentar otra vez</button>` : `<span class="sp"></span><button class="btn pri" id="rcNext">${two ? 'Seguir: el significado' : 'Listo'}</button>`;
    } else {
      fb = `<p style="text-align:center;margin:12px 0 4px">${res === 'ok' ? '<b style="color:var(--jade)">¡Bien!</b> ' : ''}<span class="mute">Escribiste: ${esc(typed)}</span></p><p style="text-align:center;font-size:19px;font-weight:600;margin:4px 0">${esc(w.m)}</p>`;
      btns = res === 'ok' ? `<span class="sp"></span><button class="btn pri" id="rcNext">Listo</button>` : `<p class="small mute" style="width:100%;text-align:center;margin:0 0 6px">¿Lo sabías? Decide tú, con honestidad.</p><button class="btn" id="rcNo">No lo sabía</button><span class="sp"></span><button class="btn pri" id="rcYes">Lo sabía</button>`;
    }
    $('#dlgin').innerHTML = `<div class="row"><div class="sp"><span class="tag red">${two ? (isW ? '1 de 2' : '2 de 2') + ' · ' : ''}${title}</span></div><button class="icon" id="rcx" aria-label="Cerrar">${ic('x')}</button></div>${body}${fb}<div class="row" style="margin-top:14px;flex-wrap:wrap">${btns}</div>${fails ? `<p class="xs mute" style="text-align:center;margin-top:8px">Llevas ${fails} ${fails === 1 ? 'fallo' : 'fallos'}: volverá pronto en tus repasos.</p>` : ''}`;
    $('#rcx').onclick = () => $('#dlg').close();
    const inp = $('#rcIn'); if (inp) { inp.focus(); inp.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#rcGo').click(); } }; }
    const h = $('#rcHint'); if (h) h.onclick = () => speak(w.h, L);
    const go = $('#rcGo'); if (go) go.onclick = () => {
      typed = $('#rcIn').value.trim(); if (!typed) { toast(isW ? 'Escribe la palabra primero.' : 'Escribe lo que crees que significa.'); return; }
      if (isW) { res = checkWord(w, typed); if (res === 'no') fails++; else speak(w.h, L); } else res = checkMeaning(w, typed);
      draw();
    };
    if (isW && res === 'no') bindConf($('#dlgin'), w, confusedWith(w, typed));
    const ag = $('#rcAgain'); if (ag) ag.onclick = () => { res = null; draw(); };
    const nx = $('#rcNext'); if (nx) nx.onclick = () => { if (isW && two) { step = 'mean'; res = null; draw(); } else finish(); };
    const y = $('#rcYes'); if (y) y.onclick = finish;
    const n = $('#rcNo'); if (n) n.onclick = () => { fails++; res = null; draw(); };
    const prim = $('#rcNext') || $('#rcAgain') || $('#rcYes'); if (prim) { prim.focus(); }
  };
  draw();
  if (!$('#dlg').open) $('#dlg').showModal();
  const i0 = $('#rcIn'); if (i0) i0.focus();
}

/* ===== Repetición espaciada (estilo SM-2 con pasos de aprendizaje) ===== */
function card(id) { return S.srs[id]; }
function addCard(id, known) {
  if (S.srs[id]) return;
  S.srs[id] = known ? { d: startOfToday() + 7 * DAY, i: 7, e: 2.6, r: 2, l: 0 } : { d: Date.now(), i: 0, e: 2.5, r: 0, l: 0 };
  if (!known) logAdd('n'); else save();
}
function grade(id, g) {
  const c = S.srs[id]; if (!c) return;
  if (g === 1) { c.l++; c.r = 0; c.i = 0; c.e = Math.max(1.3, c.e - 0.2); c.d = Date.now() + 10 * 60e3; }
  else {
    if (c.r === 0) c.i = g === 4 ? 3 : 1;
    else if (c.r === 1) c.i = g === 2 ? 2 : g === 3 ? 3 : 6;
    else c.i = Math.max(c.i + 1, Math.round(c.i * (g === 2 ? 1.2 : g === 3 ? c.e : c.e * 1.3)));
    c.e = Math.max(1.3, c.e + (g === 2 ? -0.15 : g === 4 ? 0.15 : 0));
    c.r++; c.d = startOfToday() + c.i * DAY + 4 * 3600e3;
  }
  if (g >= 3) logAdd('ok'); logAdd('r');
}
function dueIds(lang) { const now = Date.now(); return Object.keys(S.srs).filter(k => k.startsWith(lang + '|') && S.srs[k].d <= now).sort((a, b) => S.srs[a].d - S.srs[b].d); }
function fmtIvl(days) { return days < 1 ? '10 min' : days < 30 ? days + ' d' : Math.round(days / 30) + ' m'; }
function preview(id, g) { const c = Object.assign({}, S.srs[id]); if (g === 1) return '10 min'; let i; if (c.r === 0) i = g === 4 ? 3 : 1; else if (c.r === 1) i = g === 2 ? 2 : g === 3 ? 3 : 6; else i = Math.max(c.i + 1, Math.round(c.i * (g === 2 ? 1.2 : g === 3 ? c.e : c.e * 1.3))); return fmtIvl(i); }

/* ===== Voz ===== */
let voices = [];
function loadVoices() { try { voices = speechSynthesis.getVoices(); } catch (e) {} }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
const NICE_VOICE = /natural|neural|online|premium|enhanced|google|siri|multilingual|xiaoxiao|yunxi|aria|jenny|guy/i;
function langVoices(lang) {
  const pre = lang === 'zh' ? ['zh-cn', 'cmn', 'zh-hans', 'zh'] : ['en-us', 'en-gb', 'en'];
  const lg = v => (v.lang || '').replace('_', '-').toLowerCase();
  return voices.filter(v => pre.some(p => lg(v).startsWith(p)) && !(lang === 'zh' && /zh-tw|zh-hk|yue|hant/.test(lg(v))));
}
function voiceFor(lang) {
  const ok = langVoices(lang); const pick = S.voice[lang + 'V'];
  if (pick) { const v = ok.find(v => v.name === pick); if (v) return v; }
  const lg = v => (v.lang || '').replace('_', '-').toLowerCase();
  const sc = v => (NICE_VOICE.test(v.name) ? 10 : 0) + (lg(v).startsWith(lang === 'zh' ? 'zh-cn' : 'en-us') ? 3 : 0) + (v.localService ? 0 : 1);
  return ok.slice().sort((a, b) => sc(b) - sc(a))[0] || null;
}
/* Bajar la música de otras apps mientras Bambú habla (Android).
   Chrome no pide el "foco de audio" para la voz del sistema (speechSynthesis) y para sonidos muy cortos casi no se nota.
   Un sonido inaudible y corto, en bucle mientras Bambú habla, hace que Chrome pida foco "transitorio" y Android baje la música en vez de pausarla.
   Al terminar se destruye el reproductor, porque pausarlo no suelta el foco. */
const NATIVE = window.BambuAndroid || null;
/* Solo para pruebas: ?zoom=1.3 agranda todo, como un celular con letra grande. */
{ const zq = /[?&]zoom=([\d.]+)/.exec(location.search); if (zq && +zq[1] > 1 && +zq[1] < 2) document.documentElement.style.zoom = zq[1]; }
let duckEl = null, duckUrl = null, duckT = 0, duckW = 0;
const duckOk = () => (NATIVE || /Android/i.test(navigator.userAgent)) && S.voice.duck !== false;
function duckOn(maxMs) {
  if (!duckOk()) return false;
  clearTimeout(duckT); clearTimeout(duckW);
  if (NATIVE) { try { NATIVE.duck(true); duckEl = true; } catch (e) { return false; } duckW = setTimeout(() => duckOff(0), maxMs || 15000); return true; }
  try {
    if (!duckUrl) { const n = 8000, p = new Int16Array(n); for (let i = 0; i < n; i++) p[i] = i & 1 ? 1 : -1; duckUrl = URL.createObjectURL(pcmToWav(new Uint8Array(p.buffer), 8000)); }
    if (!duckEl) { duckEl = new Audio(); duckEl.loop = true; duckEl.src = duckUrl; const pp = duckEl.play(); if (pp && pp.catch) pp.catch(() => {}); }
  } catch (e) { return false; }
  duckW = setTimeout(() => duckOff(0), maxMs || 15000);
  return true;
}
function duckOff(ms) {
  clearTimeout(duckT);
  duckT = setTimeout(() => { clearTimeout(duckW); const e = duckEl; duckEl = null; if (!e) return; if (NATIVE) { try { NATIVE.duck(false); } catch (x) {} return; } try { e.pause(); e.removeAttribute('src'); e.load(); } catch (x) {} }, ms || 0);
}
function deviceSpeak(text, lang, slow) {
  if (NATIVE && NATIVE.speak) {
    let ok = false; try { ok = NATIVE.speak(String(text), lang === 'zh' ? 'zh-CN' : 'en-US', (slow ? 0.6 : 1) * S.voice.rate, S.voice.duck !== false); } catch (e) {}
    if (!ok) toast(lang === 'zh' ? 'Tu celular no tiene voz china. Instálala en Ajustes del sistema → Idioma → Texto a voz.' : 'Tu celular no tiene voz en inglés para leer esto.', 5000);
    return;
  }
  if (!('speechSynthesis' in window)) { toast('Este navegador no puede leer en voz alta.'); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = voiceFor(lang); if (v) u.voice = v; else if (lang === 'zh') toast('No encontré una voz china en tu dispositivo. Instala "Chino (China)" en los ajustes de voz del sistema.', 5000);
  u.lang = lang === 'zh' ? 'zh-CN' : 'en-US'; u.rate = (slow ? 0.6 : 1) * S.voice.rate;
  const tk = spTok, ducking = duckOn(Math.max(8000, text.length * (lang === 'zh' ? 450 : 120) / u.rate + 3000));
  if (!ducking) { speechSynthesis.speak(u); return; }
  u.onend = u.onerror = () => { if (tk === spTok) duckOff(150); };
  setTimeout(() => { if (tk === spTok) speechSynthesis.speak(u); else duckOff(400); }, 350);
}
const ACMN_URL = 'https://raw.githubusercontent.com/hugolpz/audio-cmn/master/64k/hsk/cmn-';
const REMOTE_AUDIO = () => !/claude|claudeusercontent/.test(location.hostname);
let curAud = null, spTok = 0;
function stopAudio() { duckOff(150); if (NATIVE && NATIVE.stopSpeak) try { NATIVE.stopSpeak(); } catch (e) {} try { speechSynthesis.cancel(); } catch (e) {} try { if (curAud) curAud.pause(); } catch (e) {} try { if (exAudio) exAudio.pause(); } catch (e) {} }
function playURL(url, rate) {
  return new Promise((res, rej) => {
    const a = new Audio(); curAud = a; a.preload = 'auto';
    try { a.preservesPitch = true; } catch (e) {}
    /* Como Duolingo: la música baja solo mientras suena el audio y vuelve enseguida. */
    const dk = duckOk(); if (dk) { a.onended = () => { if (curAud === a) duckOff(120); }; a.onpause = () => { if (curAud === a) duckOff(120); }; }
    a.onplaying = () => { if (dk && curAud === a) duckOn(isFinite(a.duration) ? Math.max(4000, (a.duration / (a.playbackRate || 1) + 1.5) * 1000) : 20000); res(a); }; a.onerror = () => { if (dk) duckOff(0); rej(new Error('audio')); };
    a.src = url; a.playbackRate = rate || 1;
    a.play().catch(rej);
  });
}
async function zhHuman(text) {
  await loadScript('aud-zh.js');
  const set = window.ACMN_SET || (window.ACMN_SET = new Set(String(window.ACMN || '').split('|')));
  const w = text.replace(/[，。！？、；：,.!?;:\s“”"'（）()]/g, '');
  if (w && set.has(w)) return ACMN_URL + encodeURIComponent(w) + '.mp3';
  throw new Error('sin grabación');
}
const enAud = {};
async function enHuman(text) {
  const w = text.trim().toLowerCase();
  if (!/^[a-z][a-z'-]*$/.test(w)) throw new Error('no es palabra');
  if (!(w in enAud)) {
    enAud[w] = null;
    try {
      const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(w));
      if (r.ok) { const j = await r.json(); const all = j.flatMap(e => e.phonetics || []).map(p => p.audio).filter(Boolean); enAud[w] = all.find(a => /-us\.mp3$/.test(a)) || all.find(a => /-uk\.mp3$/.test(a)) || all[0] || null; }
    } catch (e) {}
  }
  if (!enAud[w]) throw new Error('sin grabación');
  return enAud[w];
}
function b64ToBytes(b) { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function pcmToWav(bytes, rate) {
  const h = new DataView(new ArrayBuffer(44)); const W = (o, s) => { for (let i = 0; i < s.length; i++) h.setUint8(o + i, s.charCodeAt(i)); };
  W(0, 'RIFF'); h.setUint32(4, 36 + bytes.length, true); W(8, 'WAVE'); W(12, 'fmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
  h.setUint32(24, rate, true); h.setUint32(28, rate * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); W(36, 'data'); h.setUint32(40, bytes.length, true);
  return new Blob([h.buffer, bytes], { type: 'audio/wav' });
}
const GEM = 'https://generativelanguage.googleapis.com/v1beta/models/';
/* ===== Llamadas a la IA con reintentos y respaldo ===== */
const sleepMs = ms => new Promise(r => setTimeout(r, ms));
const BUSY = s => s === 429 || s === 500 || s === 502 || s === 503 || s === 504;
// Una petición con hasta 2 reintentos si el servicio está ocupado; respeta Retry-After.
async function fetchRetry(url, opts, tries = 3) {
  let last;
  for (let k = 0; k < tries; k++) {
    const r = await fetch(url, opts);
    if (!BUSY(r.status) || r.status === 429 || k === tries - 1) return r;
    last = r; const ra = +(r.headers.get('retry-after') || 0);
    await sleepMs(ra > 0 && ra <= 20 ? ra * 1000 : 1200 * (k + 1) + Math.random() * 400);
  }
  return last;
}
async function errText(r) { try { const j = await r.json(); return (j.error && (j.error.message || j.error)) || ''; } catch (e) { return ''; } }
function busyMsg(who) { return who + ' está ocupado ahora (límite de la capa gratis o mucha demanda). Espera un minuto y vuelve a intentar.'; }
// Gemini: prueba el modelo elegido y, si está ocupado o no existe, otros modelos gratis.
async function gemGenerate(body, first) {
  const models = [...new Set([first || S.ai.geminiModel || 'gemini-2.5-flash', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'])];
  let lastErr = null;
  for (const m of models) {
    const r = await fetchRetry(GEM + encodeURIComponent(m) + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': S.ai.geminiKey }, body: JSON.stringify(body) }, m === models[0] ? 3 : 2);
    if (r.ok) return r.json();
    const msg = await errText(r);
    if (r.status === 400 || r.status === 401 || r.status === 403) throw new Error(r.status === 400 && /api key/i.test(msg) ? 'La clave de Gemini no es válida. Revísala en Ajustes.' : 'Gemini ' + r.status + (msg ? ': ' + msg : ''));
    lastErr = BUSY(r.status) ? Object.assign(new Error(busyMsg('Gemini')), { busy: true }) : new Error('Gemini ' + r.status + (msg ? ': ' + msg : ''));
  }
  throw lastErr || new Error('Gemini no respondió.');
}
async function groqWhisper(wav, lang) {
  const fd = new FormData(); fd.append('file', wav, 'voz.wav'); fd.append('model', 'whisper-large-v3-turbo'); fd.append('language', lang === 'zh' ? 'zh' : 'en'); fd.append('response_format', 'json'); fd.append('temperature', '0');
  if (lang === 'zh') fd.append('prompt', '以下是普通话的句子，用简体字。');
  const r = await fetchRetry('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + S.ai.groqKey }, body: fd });
  if (!r.ok) { const m = await errText(r); throw BUSY(r.status) ? Object.assign(new Error(busyMsg('Groq')), { busy: true }) : new Error(r.status === 401 ? 'La clave de Groq no es válida. Revísala en Ajustes.' : 'Groq ' + r.status + (m ? ': ' + m : '')); }
  const j = await r.json(); return { src: 'whisper', heard: String(j.text || '').trim() };
}

async function geminiTTS(text, lang, slow) {
  const key = S.ai.geminiKey; if (!key) throw new Error('sin clave');
  const model = S.voice.gModel || 'gemini-2.5-flash-preview-tts', voice = S.voice.gVoice || 'Kore';
  const ck = 'https://bambu.tts/' + encodeURIComponent([model, voice, lang, slow ? 1 : 0, text].join('|'));
  let blob = null;
  try { const c = await caches.open('bambu-tts-v1'); const r = await c.match(ck); if (r) blob = await r.blob(); } catch (e) {}
  if (!blob) {
    const how = lang === 'zh' ? (slow ? 'Read slowly and very clearly, like a Mandarin teacher, in standard Putonghua with precise tones' : 'Read naturally in standard Mandarin Chinese (Putonghua) with clear tones')
      : (slow ? 'Read slowly and very clearly, like an English teacher, in natural American English' : 'Read naturally in American English');
    const r = await fetchRetry(GEM + encodeURIComponent(model) + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ parts: [{ text: how + ': ' + text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } }) }, 2);
    if (!r.ok) { let m = ''; try { m = (await r.json()).error.message; } catch (e) {} throw new Error('Gemini ' + r.status + (m ? ': ' + m : '')); }
    const j = await r.json(); const p = (((j.candidates || [])[0] || {}).content || {}).parts || []; const d = p.find(x => x.inlineData);
    if (!d) throw new Error('Gemini no devolvió audio');
    const rate = +(((d.inlineData.mimeType || '').match(/rate=(\d+)/) || [])[1]) || 24000;
    blob = pcmToWav(b64ToBytes(d.inlineData.data), rate);
    try { const c = await caches.open('bambu-tts-v1'); await c.put(ck, new Response(blob, { headers: { 'Content-Type': 'audio/wav' } })); } catch (e) {}
  }
  return URL.createObjectURL(blob);
}
let ttsWarned = false;
async function speak(text, lang, slow) {
  text = String(text || '').trim(); if (!text) return;
  stopAudio(); const tok = ++spTok;
  const eng = S.voice.engine || 'auto', tries = [];
  if (eng !== 'device' && REMOTE_AUDIO()) {
    if (eng === 'auto') tries.push(lang === 'zh' ? [() => zhHuman(text), slow ? 0.72 : 1] : [() => enHuman(text), slow ? 0.75 : 1]);
    if (S.ai.geminiKey) tries.push([() => geminiTTS(text, lang, slow), 1, true]);
  }
  for (const [get, rate, gem] of tries) {
    try { const u = await get(); if (tok !== spTok) return; await playURL(u, rate); return; }
    catch (e) { if (tok !== spTok) return; if (gem && !ttsWarned) { ttsWarned = true; toast('La voz de Gemini no respondió (' + (e.message || 'error') + '). Uso la voz del dispositivo.', 5000); } }
  }
  if (tok === spTok) deviceSpeak(text, lang, slow);
}

/* ===== Grabación y corrección de pronunciación con IA ===== */
function aiVoiceReady() { return REMOTE_AUDIO() && !!(S.ai.geminiKey || S.ai.groqKey) && !!(navigator.mediaDevices && window.MediaRecorder); }
async function recStart() {
  const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const mr = new MediaRecorder(st); const ch = [];
  mr.ondataavailable = e => { if (e.data && e.data.size) ch.push(e.data); };
  mr.start();
  return { stop: () => new Promise(res => { mr.onstop = () => { st.getTracks().forEach(t => t.stop()); res(new Blob(ch, { type: mr.mimeType || 'audio/webm' })); }; mr.stop(); }) };
}
async function toWav16k(blob) {
  const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC();
  const buf = await ac.decodeAudioData(await blob.arrayBuffer()); try { ac.close(); } catch (e) {}
  const sr = 16000, off = new OfflineAudioContext(1, Math.max(1, Math.ceil(buf.duration * sr)), sr);
  const s = off.createBufferSource(); s.buffer = buf; s.connect(off.destination); s.start();
  const f = (await off.startRendering()).getChannelData(0); const pcm = new Int16Array(f.length);
  let peak = 0; for (let i = 0; i < f.length; i++) { const v = Math.max(-1, Math.min(1, f[i])); peak = Math.max(peak, Math.abs(v)); pcm[i] = v * 0x7fff; }
  return { wav: pcmToWav(new Uint8Array(pcm.buffer), sr), secs: buf.duration, peak };
}
function blobToB64(b) { return new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = ko; r.readAsDataURL(b); }); }
async function pronCheck(wav, target, py, lang) {
  if (S.ai.geminiKey) {
    const prompt = lang === 'zh'
      ? `Eres un profesor de pronunciación de chino mandarín, exigente pero amable, para un estudiante hispanohablante. El estudiante intentó decir: "${target}"${py ? ` (pinyin: ${py})` : ''}. Escucha el audio con atención. Evalúa cada sílaba por separado: inicial, final y TONO (di qué tono escuchaste: 1, 2, 3, 4 o neutro). Responde SOLO con JSON: {"heard":"lo que realmente oíste, en caracteres","heard_py":"pinyin con tonos de lo que oíste","score":0-100,"items":[{"t":"carácter objetivo","want":"pinyin correcto","got":"pinyin que oíste","ok":true|false,"note":"nota breve en español solo si hay error"}],"tips":["máximo 3 consejos cortos en español"]}. Sé honesto: si el audio está en silencio o no se entiende, score 0 y dilo en tips.`
      : `Eres un profesor de pronunciación de inglés, exigente pero amable, para un estudiante hispanohablante. El estudiante intentó decir: "${target}". Escucha el audio con atención. Evalúa cada palabra: sonidos, acento (stress) y errores típicos de hispanohablantes (vocales, th, v/b, sh, terminaciones -ed/-s). Responde SOLO con JSON: {"heard":"lo que realmente oíste","heard_py":"","score":0-100,"items":[{"t":"palabra","want":"pronunciación esperada en IPA","got":"lo que oíste, en IPA o descrito","ok":true|false,"note":"nota breve en español solo si hay error"}],"tips":["máximo 3 consejos cortos en español"]}. Sé honesto: si el audio está en silencio o no se entiende, score 0 y dilo en tips.`;
    let j;
    try { j = await gemGenerate({ contents: [{ parts: [{ inlineData: { mimeType: 'audio/wav', data: await blobToB64(wav) } }, { text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.2 } }); }
    catch (e) { if (S.ai.groqKey) { const w2 = await groqWhisper(wav, lang); w2.note = 'Gemini estaba ocupado, así que lo revisé con Whisper (Groq), que no juzga cada tono.'; return w2; } throw e; }
    const t = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text || '').join('');
    let o; try { o = JSON.parse(t.replace(/^```(json)?|```$/g, '').trim()); } catch (e) { o = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); }
    return { src: 'gemini', heard: o.heard || '', heardPy: o.heard_py || '', score: Math.max(0, Math.min(100, Math.round(+o.score || 0))), items: Array.isArray(o.items) ? o.items : [], tips: Array.isArray(o.tips) ? o.tips.slice(0, 3) : [] };
  }
  return groqWhisper(wav, lang);
}
async function zhPyOf(s) {
  const cs = [...s].filter(isHan); if (!cs.length) return ''; await loadDict(cs.join(''));
  const idx = bundledZh(); const out = []; let i = 0;
  while (i < cs.length) { let hit = null; for (let n = Math.min(4, cs.length - i); n > 1; n--) { const w = cs.slice(i, i + n).join(''); const b = idx.get(w); if (b && b.py) { hit = [b.py, n]; break; } } if (hit) { out.push(hit[0]); i += hit[1]; } else { const b = bestReading(cs[i]); out.push(b ? b[0].split(' ')[0] : '?'); i++; } }
  return out.join(' ');
}

/* ===== Micrófono ===== */
let dict = null; // dictado de la página de Claude, si existe
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let recState = null;
function micStart(lang, onText, onEnd) {
  if (dict) {
    let acc = '';
    const off1 = dict.onFinal(({ text }) => { acc += text; onText(acc); });
    const off2 = dict.onPartial(({ text }) => onText(acc + text));
    const off3 = dict.onState(({ state }) => { if (state === 'idle') { [off1,off2,off3].forEach(f => typeof f === 'function' && f()); recState = null; onEnd(acc); } });
    dict.start().catch(e => { recState = null; toast('No pude usar el micrófono: ' + (e && e.code || 'error')); onEnd(''); });
    recState = { stop: () => dict.stop() };
    return true;
  }
  if (!SR) { toast('Tu navegador no reconoce voz. Usa Chrome o Edge.'); return false; }
  const r = new SR(); r.lang = lang === 'zh' ? 'zh-CN' : 'en-US'; r.interimResults = true; r.maxAlternatives = 1; r.continuous = false;
  let fin = '';
  r.onresult = e => { let t = ''; for (const res of e.results) t += res[0].transcript; fin = t; onText(t); };
  r.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Permite el micrófono para practicar la pronunciación.'); };
  r.onend = () => { recState = null; onEnd(fin); };
  try { r.start(); } catch (e) { toast('No pude iniciar el micrófono.'); return false; }
  recState = { stop: () => r.stop() };
  return true;
}
function compare(target, said, lang) {
  if (lang === 'zh') {
    const T = [...target].filter(isHan), Sd = [...said].filter(isHan); const pool = Sd.slice();
    const res = T.map(c => { const k = pool.indexOf(c); if (k >= 0) { pool.splice(k, 1); return [c, true]; } return [c, false]; });
    return { parts: res, score: T.length ? Math.round(100 * res.filter(x => x[1]).length / T.length) : 0 };
  }
  const tok = s => s.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean);
  const T = tok(target), pool = tok(said);
  const res = T.map(w => { const k = pool.indexOf(w); if (k >= 0) { pool.splice(k, 1); return [w, true]; } return [w, false]; });
  return { parts: res, score: T.length ? Math.round(100 * res.filter(x => x[1]).length / T.length) : 0 };
}

/* ===== Trazos ===== */
const strokeFiles = { '1-3': 'strokes-1-3.js', '4': 'strokes-4.js', '5': 'strokes-5.js', '6': 'strokes-6.js' };
const loaded = {};
function loadScript(src) { return loaded[src] || (loaded[src] = new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete loaded[src]; ko(new Error('load')); }; document.body.appendChild(s); })); }
async function ensureStrokes(chars) {
  window.STROKES = window.STROKES || {};
  const lv = S.tracks.zh.level;
  if (strokeFiles[lv]) await loadScript(strokeFiles[lv]).catch(() => {});
  for (const f of Object.values(strokeFiles)) { if (chars.every(c => STROKES[c])) break; await loadScript(f).catch(() => {}); }
  const miss = [...new Set(chars.filter(c => !STROKES[c]).map(c => 'strokes-x-' + String(c.codePointAt(0) % 24).padStart(2, '0') + '.js'))];
  await Promise.all(miss.map(f => loadScript(f).catch(() => {})));
}
const css = v => { const sp = document.createElement('span'); sp.style.color = 'var(' + v + ')'; document.body.appendChild(sp); const c = getComputedStyle(sp).color; sp.remove(); return safeColor(c); };
/* HanziWriter solo acepta #rgb, #rrggbb o rgb()/rgba(); cualquier otro formato lo rompe */
function safeColor(c, fb = '#1b1712') {
  c = String(c || '').trim();
  if (/^#([0-9a-f]{3}){1,2}$/i.test(c) || /^rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*(,\s*[\d.]+\s*)?\)$/i.test(c)) return c;
  try { const cv = document.createElement('canvas').getContext('2d'); cv.fillStyle = fb; cv.fillStyle = c; const o = cv.fillStyle; if (/^#([0-9a-f]{6})$/i.test(o) || /^rgba?\(/i.test(o)) return o.replace(/\s+/g, ''); } catch (e) {}
  return fb;
}
function gridSVG() { return '<svg class="grid" viewBox="0 0 100 100" aria-hidden="true"><g stroke="currentColor" stroke-width=".4" opacity=".18" stroke-dasharray="2 2"><line x1="0" y1="0" x2="100" y2="100"/><line x1="100" y1="0" x2="0" y2="100"/><line x1="50" y1="0" x2="50" y2="100"/><line x1="0" y1="50" x2="100" y2="50"/></g></svg>'; }
function makeWriter(el, ch, size, opts = {}) {
  el.innerHTML = '';
  if (!window.HanziWriter) { el.textContent = ch; return null; }
  const ink = css('--ink') || '#17130f';
  try { return HanziWriter.create(el, ch, Object.assign({
    width: size, height: size, padding: Math.round(size * .06), showOutline: true, showCharacter: false,
    strokeColor: ink, radicalColor: css('--red'), outlineColor: 'rgba(150,140,130,0.35)', drawingColor: '#c8102e', highlightColor: '#0b7a5c',
    strokeAnimationSpeed: 1.1, delayBetweenStrokes: 120, drawingWidth: Math.max(14, size / 16),
    charDataLoader: (c, onLoad, onErr) => { const d = window.STROKES && STROKES[c]; d ? onLoad(d) : onErr('sin datos'); }
  }, opts)); } catch (e) { el.innerHTML = '<div class="hz" style="font-size:' + Math.round(size * .7) + 'px;text-align:center;line-height:' + size + 'px">' + esc(ch) + '</div>'; console.warn('trazos', e); return null; }
}

/* ===== IA gratis (Groq, Gemini u Ollama) ===== */
function sysPrompt() {
  const z = S.tracks.zh, e = S.tracks.en;
  return 'Eres un tutor de idiomas paciente, preciso y breve para un hispanohablante. Responde en español salvo que se pida otro idioma. ' +
    'Nivel del estudiante: chino ' + levelName('zh', z.level) + ' (HSK 3.0), meta de examen ' + S.exam.zh + '; inglés ' + levelName('en', e.level) + ', meta ' + S.exam.en + '. ' +
    'En chino usa siempre caracteres simplificados, pinyin con marcas de tono y traducción al español y al inglés. ' +
    'En inglés da definiciones en inglés claro y luego en español. No uses tablas. Usa listas cortas.';
}
const GROQ_PREF = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
async function groqModels(key) {
  if (!key) return [];
  try { const r = await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: 'Bearer ' + key } }); if (!r.ok) return [];
    const j = await r.json(); return (j.data || []).filter(m => m.active !== false && !/whisper|tts|guard|safeguard|orpheus|playai|prompt-guard/i.test(m.id)).map(m => m.id).sort((x, y) => (GROQ_PREF.indexOf(x) + 1 || 99) - (GROQ_PREF.indexOf(y) + 1 || 99)); }
  catch (e) { return []; }
}
async function groqPickModel(key, cur) { const ms = await groqModels(key); return ms.find(m => m !== cur) || null; }
function aiReady() { const a = S.ai; return a.provider === 'ollama' ? !!a.ollamaUrl : a.provider === 'groq' ? !!a.groqKey : !!a.geminiKey; }
async function ai(messages, system) {
  const a = S.ai; system = system || sysPrompt();
  if (!aiReady()) { openSettings('ia'); throw new Error('Configura tu IA gratis en Ajustes.'); }
  const viaGroq = async (retry = true) => {
    const r = await fetchRetry('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + a.groqKey }, body: JSON.stringify({ model: a.groqModel || GROQ_DEF, temperature: 0.7, messages: [{ role: 'system', content: system }, ...messages] }) });
    const j = await r.json().catch(() => ({}));
    const msg = (j.error && j.error.message) || '';
    if (!r.ok && retry && (r.status === 404 || /model|decommission/i.test(msg)) && r.status !== 401) {
      const m = await groqPickModel(a.groqKey, a.groqModel);
      if (m && m !== a.groqModel) { a.groqModel = m; save(); return viaGroq(false); }
    }
    if (!r.ok) throw BUSY(r.status) ? Object.assign(new Error(busyMsg('Groq')), { busy: true }) : new Error(r.status === 401 ? 'La clave de Groq no es válida. Revísala en Ajustes.' : msg || 'Groq ' + r.status);
    return j.choices[0].message.content;
  };
  const viaGemini = async () => {
    const j = await gemGenerate({ systemInstruction: { parts: [{ text: system }] }, contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })) }, a.geminiModel);
    return (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  };
  try {
    if (a.provider === 'ollama') {
      const r = await fetch(a.ollamaUrl.replace(/\/$/, '') + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: a.ollamaModel, stream: false, messages: [{ role: 'system', content: system }, ...messages] }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j.message.content;
    }
    const first = a.provider === 'groq' ? viaGroq : viaGemini, other = a.provider === 'groq' ? (a.geminiKey ? viaGemini : null) : (a.groqKey ? viaGroq : null);
    try { return await first(); }
    catch (e) { if (other && (e.busy || e instanceof TypeError)) return await other(); throw e; }
  } catch (e) {
    if (e instanceof TypeError) throw new Error(a.provider === 'ollama' ? 'No pude conectar con Ollama. ¿Está abierto y con OLLAMA_ORIGINS configurado? (ver Ajustes)' : 'No pude conectar con la IA. Revisa tu internet y vuelve a intentar.');
    throw e;
  }
}

function fmt(t) {
  /* La IA a veces une palabras con espacios que no se cortan y la línea se sale de la tarjeta */
  const lines = String(t || '').replace(/\r/g, '').replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/[\u200b\u2060\ufeff]/g, '').split('\n'); let out = '', inList = false;
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<span class="kbd">$1</span>');
  for (const l of lines) {
    const li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (li) { if (!inList) { out += '<ul>'; inList = true; } out += '<li>' + inline(li[1]) + '</li>'; continue; }
    if (inList) { out += '</ul>'; inList = false; }
    if (!l.trim()) continue;
    const hd = l.match(/^#{1,4}\s*(.+)$/);
    out += hd ? '<p><b>' + inline(hd[1]) + '</b></p>' : '<p>' + inline(l) + '</p>';
  }
  return out + (inList ? '</ul>' : '');
}
const SHIM = '<div class="shimmer" style="width:92%"></div><div class="shimmer" style="width:78%"></div><div class="shimmer" style="width:60%"></div>';
async function aiInto(el, messages, btn, system) {
  el.innerHTML = SHIM; if (btn) btn.disabled = true;
  try { const t = await ai(messages, system); el.innerHTML = fmt(t); logAdd('a'); return t; }
  catch (e) { el.textContent = '⚠ ' + e.message; }
  finally { if (btn) btn.disabled = false; }
}
const inClaude = () => !!(window.claude && claude.use);

/* ===== Iconos ===== */
const IC = {
  chev: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  book: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7z"/>',
  lib: '<path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z"/><path d="M5 18a2 2 0 0 1 2-2h11"/><path d="M9 8h5"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  brush: '<path d="M18 3l3 3-9 9-3-3z"/><path d="M9 12c-3 0-5 2-5 5 0 1-1 2-2 2 2 2 7 2 9-1 1-2 0-4-2-6z"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  award: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8"/>',
  chart: '<path d="M4 20V11M10 20V4M16 20v-6M22 20H2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.8 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3.1 14H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 20.9 10H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  auto: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
  vol: '<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  slow: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  left: '<path d="M15 18l-6-6 6-6"/>', right: '<path d="M9 18l6-6-6-6"/>',
  wave: '<path d="M2 12c2-5 4-5 6 0s4 5 6 0 4-5 6 0"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>', x: '<path d="M18 6L6 18M6 6l12 12"/>',
  flame: '<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-9-2 2-2 4-2 4s-2-2-1-6C8 6 5 9 5 15c0 4 3 7 7 7z"/>',
  bulb: '<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  dl: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>'
};
const ic = (n, st = '') => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="${st}">${IC[n] || ''}</svg>`;
$$('[data-ic]').forEach(el => el.outerHTML = ic(el.dataset.ic));

/* ===== Tema ===== */
function applyTheme() {
  const r = document.documentElement; if (S.theme === 'auto') delete r.dataset.theme; else r.dataset.theme = S.theme;
  const name = { auto: 'Tema automático', light: 'Tema claro', dark: 'Tema oscuro' }[S.theme];
  $$('.themeLbl').forEach(e => e.textContent = name);
  $$('[data-act="theme"] svg').forEach(s => s.outerHTML = ic({ auto: 'auto', light: 'sun', dark: 'moon' }[S.theme]));
  if (NATIVE && NATIVE.setBars) try { NATIVE.setBars(S.theme === 'dark' || (S.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)); } catch (e) {}
}
function cycleTheme() { S.theme = { auto: 'light', light: 'dark', dark: 'auto' }[S.theme] || 'auto'; S.themeT = Date.now(); save(); applyTheme(); render(); }

/* ===== Navegación ===== */
const NAV = [['hoy', 'Hoy', 'home'], ['aprender', 'Aprender', 'book'], ['repasar', 'Repasar', 'repeat'], ['practicar', 'Practicar', 'brush'], ['gramatica', 'Gramática', 'layers'], ['libro', 'Libro HSK', 'lib'], ['mias', 'Mis palabras', 'bookmark'], ['tutor', 'Tutor IA', 'spark'], ['examen', 'Exámenes', 'award'], ['progreso', 'Progreso', 'chart']];
let view = 'hoy';
function renderNav() {
  const due = dueIds(S.lang).length;
  const badge = v => v === 'repasar' && due ? `<span class="badge">${due > 99 ? '99+' : due}</span>` : '';
  $('#nav').innerHTML = NAV.map(([v, n, i]) => `<button data-v="${v}" aria-current="${v === view ? 'page' : 'false'}">${ic(i)}${n}${badge(v)}</button>`).join('');
  const more = ['gramatica', 'libro', 'mias', 'tutor', 'examen', 'progreso'].includes(view);
  $('#tabbar').innerHTML = NAV.slice(0, 4).map(([v, n, i]) => `<button data-v="${v}" aria-current="${v === view ? 'page' : 'false'}">${ic(i)}${n}${badge(v)}</button>`).join('') + `<button data-v="mas" aria-current="${more ? 'page' : 'false'}">${ic('more')}Más</button>`;
  const st = streak();
  $('#sideStreak').innerHTML = `<span style="color:var(--red)">${ic('flame', 'width:26px;height:26px')}</span><div><b>${st}</b> <span class="small mute">${st === 1 ? 'día seguido' : 'días seguidos'}</span><div class="xs mute">Mejor racha: ${bestStreak()}</div></div>`;
}
function go(v) {
  if (v === 'mas') return openMore();
  view = v; $$('main > section').forEach(s => s.hidden = s.id !== 'v-' + v);
  if (recState) recState.stop();
  render(); window.scrollTo({ top: 0 });
  try { history.replaceState(null, '', '#' + v); } catch (e) {}
}
function setLang(l) { S.lang = l; save(); $$('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === l)); render(); }
document.addEventListener('click', e => {
  const n = e.target.closest('#nav button, #tabbar button'); if (n) return go(n.dataset.v);
  const lb = e.target.closest('[data-lang]'); if (lb) return setLang(lb.dataset.lang);
  const a = e.target.closest('[data-act]'); if (a) { const k = a.dataset.act; if (k === 'search') openSearch(); else if (k === 'add') { if ($('#dlg').open) $('#dlg').close(); openAdd(); } else if (k === 'theme') cycleTheme(); else if (k === 'settings') openSettings(); return; }
  const g = e.target.closest('[data-go]'); if (g) { if ($('#dlg').open && g.closest('#dlg')) $('#dlg').close(); if (g.dataset.sub) prTab = g.dataset.sub; go(g.dataset.go); }
});
/* La app lleva sola la cuenta de los días: cuando terminas las palabras de un día, al día siguiente pasas solo al próximo.
   Nunca avanza más de un día por fecha, así no se te juntan palabras nuevas. */
function autoDay() {
  const tk = todayKey(), moved = []; let ch = false;
  for (const l of ['zh', 'en']) {
    const t = S.tracks[l]; if (!t || t.level === 'mia') continue;
    const dw = dayWords(l, t.day), done = dw.length > 0 && dw.every(x => card(x.id));
    if (!done) { if (t.doneOn) { delete t.doneOn; ch = true; } continue; }
    if (!t.doneOn) { t.doneOn = tk; ch = true; continue; }
    if (t.doneOn < tk && t.day < maxDay(l)) { t.day++; delete t.doneOn; ch = true; moved.push(l); }
  }
  if (ch) save();
  return moved;
}
function render() {
  const moved = autoDay();
  if (moved.length) { learnDay = null; selW = 0; setTimeout(() => toast(moved.map(l => (l === 'zh' ? 'Chino' : 'Inglés') + ': Día ' + S.tracks[l].day).join(' · ') + '. Nuevo día, nuevas palabras.', 4500), 400); }
  renderNav();
  ({ hoy: rHoy, aprender: rAprender, repasar: rRepasar, practicar: rPracticar, gramatica: rGram, libro: rLibro, mias: rMias, tutor: rTutor, examen: rExamen, progreso: rProgreso })[view]();
  if (view === 'progreso') { const lc = leechCard(S.lang); if (lc) { $('#v-progreso').insertAdjacentHTML('beforeend', lc); $('#leechNow').onclick = () => { const now = Date.now(); Object.keys(S.srs).filter(k => k.startsWith(S.lang + '|') && isLeech(k)).forEach(k => { S.srs[k].d = Math.min(S.srs[k].d, now); }); save(); rv = null; go('repasar'); }; } }
}
function openMore() {
  $('#dlgin').innerHTML = `<div class="row"><h2 class="sp" style="margin:0">Más</h2><button class="icon" id="mx" aria-label="Cerrar">${ic('x')}</button></div>
  <div class="sheet" style="margin-top:8px">${NAV.slice(4).map(([v, n, i]) => `<button class="it" data-v2="${v}">${ic(i)}${n}</button>`).join('')}
  <button class="it" data-v2="add">${ic('plus')}Agregar desde una frase</button><button class="it" data-v2="search">${ic('search')}Buscar palabra</button><button class="it" data-v2="theme">${ic('moon')}<span class="themeLbl"></span></button><button class="it" data-v2="settings">${ic('gear')}Ajustes</button></div>`;
  applyTheme();
  $('#mx').onclick = () => $('#dlg').close();
  $$('[data-v2]').forEach(b => b.onclick = () => { const v = b.dataset.v2; $('#dlg').close(); if (v === 'search') openSearch(); else if (v === 'add') openAdd(); else if (v === 'theme') cycleTheme(); else if (v === 'settings') openSettings(); else go(v); });
  $('#dlg').showModal();
}
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('div'); c.className = 'confetti';
  const cols = ['#c8102e', '#e8c25a', '#0b7a5c', '#1d6fd6', '#ff6b7a'];
  c.innerHTML = Array.from({ length: 70 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${cols[i % 5]};animation-delay:${Math.random() * .6}s;animation-duration:${1.4 + Math.random()}s"></i>`).join('');
  document.body.appendChild(c); setTimeout(() => c.remove(), 3200);
}
const actLevel = n => n === 0 ? '' : n < 10 ? 'l1' : n < 30 ? 'l2' : 'l3';
const dkey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function ring(frac, label, sub) {
  const r = 38, c = 2 * Math.PI * r;
  return `<div class="ring"><svg viewBox="0 0 86 86"><circle cx="43" cy="43" r="${r}" fill="none" stroke="#ffffff33" stroke-width="8"/><circle cx="43" cy="43" r="${r}" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.min(1, frac))}"/></svg><b><span>${label}<small>${sub}</small></span></b></div>`;
}
const tzgSVG = '<svg viewBox="0 0 100 100" aria-hidden="true"><g stroke="#c8102e" stroke-width=".6" opacity=".35" stroke-dasharray="3 3"><line x1="0" y1="0" x2="100" y2="100"/><line x1="100" y1="0" x2="0" y2="100"/><line x1="50" y1="0" x2="50" y2="100"/><line x1="0" y1="50" x2="100" y2="50"/></g></svg>';

/* ===== HOY ===== */
function rHoy() {
  const L = S.lang, t = S.tracks[L], dw = dayWords(L), learned = dw.filter(w => card(w.id)).length;
  const due = dueIds(L).length, td = today(), first = dw.find(w => !card(w.id)) || dw[0];
  const notes = dw.filter(w => (S.notes[w.id] || '').trim()).length;
  const goals = [
    ['book', 'Aprende las palabras nuevas del día', learned + ' de ' + dw.length, learned >= dw.length && dw.length > 0, 'aprender', ''],
    ['repeat', 'Haz los repasos pendientes', due ? due + ' pendientes' : 'al día', due === 0 && Object.keys(S.srs).some(k => k.startsWith(L + '|')), 'repasar', ''],
    L === 'zh' ? ['brush', 'Escribe 5 caracteres de memoria', Math.min(td.s || 0, 5) + ' de 5', (td.s || 0) >= 5, 'practicar', 'trazos'] : ['pen', 'Escribe 3 oraciones tuyas', Math.min(notes, 3) + ' de 3', notes >= 3, 'aprender', ''],
    L === 'zh' ? ['wave', 'Entrena 5 palabras de tonos', Math.min(td.t || 0, 5) + ' de 5', (td.t || 0) >= 5, 'practicar', 'tonos'] : ['mic', 'Pronuncia 5 palabras en voz alta', Math.min(td.p || 0, 5) + ' de 5', (td.p || 0) >= 5, 'practicar', 'hablar'],
    L === 'zh' ? ['mic', 'Pronuncia 5 palabras en voz alta', Math.min(td.p || 0, 5) + ' de 5', (td.p || 0) >= 5, 'practicar', 'hablar'] : ['grid', 'Juega una ronda de parejas', (td.g || 0) ? 'hecho' : 'pendiente', (td.g || 0) > 0, 'practicar', 'parejas']
  ];
  const done = goals.filter(g => g[3]).length;
  const wk = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - d.getDay() + i); return d; }), todayIdx = new Date().getDay();
  const wd = new Date().getDay(), weekend = wd === 0 || wd === 6;
  $('#v-hoy').innerHTML = `
  <div class="hero">
    <div>
      <span class="pill">${esc(levelName(L, t.level))}</span><span class="pill">Día ${t.day} de ${maxDay(L)}</span>
      <h1>${L === 'zh' ? '今天学中文' : 'Today: English'}</h1>
      <p style="opacity:.92;margin:0">${done === goals.length ? '¡Cumpliste todas las metas de hoy! Mañana sigues con el mismo ritmo.' : done ? 'Vas muy bien. Te quedan ' + (goals.length - done) + ' metas para cerrar el día.' : 'Cinco metas cortas y el día queda hecho.'}</p>
      <div class="hstats">
        ${ring(done / goals.length, done + '/' + goals.length, 'metas')}
        <div class="hstat"><b>${learned}/${dw.length}</b><span>nuevas hoy</span></div>
        <div class="hstat"><b>${due}</b><span>repasos</span></div>
        <div class="hstat"><b>${streak()}</b><span>${streak() === 1 ? 'día seguido' : 'días seguidos'}</span></div>
      </div>
      <div class="row">${due ? `<button class="btn" data-go="repasar">Repasar ${due} primero</button>${learned < dw.length ? `<button class="btn ghost" data-go="aprender">Luego las nuevas</button>` : ''}` : `<button class="btn" data-go="${learned < dw.length ? 'aprender' : 'practicar'}">${learned < dw.length ? 'Aprender las de hoy' : 'Practicar'}</button>`}</div>
    </div>
    ${first ? `<div class="paper" id="heroWord" title="Toca para escuchar">
      <div class="lbl">Palabra del día</div>
      ${L === 'zh' ? `${zhBlock(first.h, first.py, 'herohz', '', 'py')}` : `<div class="en">${esc(first.h)}</div>`}
      <div class="m">${esc(first.m)}</div>
      <div class="xs" style="margin-top:8px;color:#9a928a">${ic('vol', 'width:14px;height:14px;vertical-align:-2px')} toca para escuchar</div>
    </div>` : '<div></div>'}
  </div>
  <div class="grid2" style="margin-top:18px">
    <div class="card"><div class="row"><h2 class="sp" style="margin:0">Metas de hoy</h2><span class="tag ${done === goals.length ? 'jade' : 'red'}">${done} de ${goals.length}</span></div>
      ${goals.map(g => `<div class="goal"><div class="tick ${g[3] ? 'on' : ''}">${ic('check')}</div><span class="gi">${ic(g[0])}</span><div class="sp"><b>${esc(g[1])}</b><div class="small mute">${esc(g[2])}</div></div><button class="btn sm" data-go="${g[4]}" data-sub="${g[5]}">${g[3] ? 'Otra vez' : 'Ir'}</button></div>`).join('')}
    </div>
    <div class="stack">
      <div class="card">
        <h2>Tus dos ritmos</h2>
        ${['zh', 'en'].map(l => { const tt = S.tracks[l], dw2 = dayWords(l), ln = dw2.filter(w => card(w.id)).length, pct = 100 * (tt.day - 1) / maxDay(l); return `<div class="track"><div class="row"><b class="sp">${l === 'zh' ? '中文 · ' : 'English · '}${esc(levelName(l, tt.level))}</b><span class="small mute">${pct.toFixed(0)}%</span></div><div class="meter" style="margin:6px 0"><i style="width:${pct.toFixed(1)}%"></i></div><div class="small mute">Día ${tt.day} de ${maxDay(l)} · hoy ${ln}/${dw2.length} nuevas · ${dueIds(l).length} repasos</div></div>`; }).join('')}
        ${L === 'zh' && t.level === '1-3' && learned >= dw.length && dw.length && t.day >= maxDay(L) ? `<button class="btn pri" id="toHsk4" style="margin-top:6px">${ic('check')}Terminé el repaso: pasar a HSK 4</button>` : ''}
        ${learned >= dw.length && dw.length && t.day < maxDay(L) ? `<p class="small" style="margin:8px 0 4px">${ic('check', 'width:14px;height:14px;vertical-align:-2px')} Listo por hoy. Mañana pasas solo al Día ${t.day + 1}.</p><button class="btn sm ghost" id="nextDay">Empezar el Día ${t.day + 1} ahora</button>` : ''}
      </div>
      <div class="card newcard"><div class="row"><span class="gi">${ic('plus')}</span><div class="sp"><b>¿Encontraste una palabra que no sabes?</b><div class="small mute">Pega la frase, toca la palabra y queda en tu repaso con su contexto.</div></div><button class="btn pri sm" data-act="add">Agregar</button></div>${mineRows(L).length ? `<div class="xs mute" style="margin-top:6px">${mineRows(L).length} en <button class="linkish" data-go="mias">Mis palabras</button></div>` : ''}</div>
      <div class="card">
        <div class="row"><h2 class="sp" style="margin:0">Esta semana</h2><span class="small mute">${weekend ? 'Fin de semana: repasa lo de la semana y avanza a tu ritmo.' : 'Entre semana: chino 70 min, inglés 30 min.'}</span></div>
        <div class="week">${wk.map((d, i) => `<div class="${i === todayIdx ? 'now' : i > todayIdx ? 'later' : ''}" title="${d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}"><i class="${i > todayIdx ? '' : actLevel(act(dkey(d)))}"></i>${['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'][i]}</div>`).join('')}</div>
      </div>
    </div>
  </div>
  <details class="method card" style="margin-top:18px">
    <summary>${ic('bulb')}Cómo funciona el método</summary>
    <div class="steps" style="margin-top:12px">
      <div class="step"><div class="n">1</div><h3>Codifica</h3><p class="small mute">Escucha la palabra, mira el orden de trazos y escribe tu propio truco. Sonido, forma y sentido juntos se recuerdan mejor.</p></div>
      <div class="step"><div class="n">2</div><h3>Recuerda</h3><p class="small mute">Antes de ver la respuesta, intenta decirla o escribirla. El esfuerzo de recordar es lo que la fija.</p></div>
      <div class="step"><div class="n">3</div><h3>Espacia</h3><p class="small mute">Cada acierto aleja el próximo repaso: 1, 3, 8, 20 días… Lo difícil vuelve pronto.</p></div>
      <div class="step"><div class="n">4</div><h3>Úsala</h3><p class="small mute">Escribe tu oración, pronúnciala en voz alta y juega con ella. Usarla la convierte en tuya.</p></div>
    </div>
  </details>`;
  const hw = $('#heroWord'); if (hw && first) hw.onclick = () => speak(first.h, L);
  const h4 = $('#toHsk4'); if (h4) h4.onclick = () => { t.level = '4'; t.day = 1; t.per = 15; save(); confetti(); toast('¡Repaso de HSK 1-3 completo! Ahora sigues con HSK 4, 15 palabras al día.'); render(); };
  const nd = $('#nextDay'); if (nd) nd.onclick = () => { t.day++; delete t.doneOn; learnDay = null; save(); confetti(); toast('¡Día ' + (t.day - 1) + ' completo! Ahora estás en el Día ' + t.day + '.'); render(); };
  if (done === goals.length && S.cele !== todayKey() + L) { S.cele = todayKey() + L; save(); confetti(); }
}

/* ===== APRENDER ===== */
let selW = 0, learnDay = null;
function extLinks(w) {
  const q = encodeURIComponent(w.h);
  return w.lang === 'zh'
    ? `<div class="ext"><a href="https://youglish.com/pronounce/${q}/chinese" target="_blank" rel="noopener">${ic('play', 'width:14px;height:14px;vertical-align:-2px')} Oírla en videos reales</a><a href="https://www.mdbg.net/chinese/dictionary?wdqb=${q}" target="_blank" rel="noopener">Diccionario MDBG</a></div>`
    : `<div class="ext"><a href="https://youglish.com/pronounce/${q}/english" target="_blank" rel="noopener">${ic('play', 'width:14px;height:14px;vertical-align:-2px')} Hear it in real videos</a><a href="https://dictionary.cambridge.org/search/direct/?datasetsearch=english-spanish&q=${q}" target="_blank" rel="noopener">Cambridge</a></div>`;
}
function rAprender() {
  const L = S.lang, t = S.tracks[L]; if (learnDay === null || learnDay > maxDay(L)) learnDay = t.day;
  const base = dayWords(L, learnDay), baseDone = base.length > 0 && base.every(x => card(x.id)), onToday = learnDay === t.day && t.level !== 'mia';
  const extra = onToday && baseDone ? myBatch(L) : [], waiting = onToday && !baseDone && myPerDay() ? Math.min(myPerDay(), myQueue(L).length) : 0;
  const dw = base.concat(extra); if (selW >= dw.length) selW = 0;
  const w = dw[selW], got = dw.filter(x => card(x.id)).length;
  $('#v-aprender').innerHTML = `
  <div class="head"><div class="sp"><div class="eyebrow">${esc(levelName(L, t.level))}</div><h1>Aprender · Día ${learnDay}</h1></div>
    <div class="row"><button class="btn sm" data-act="add">${ic('plus')}Agregar</button><button class="icon" id="dPrev" aria-label="Día anterior">${ic('left')}</button><button class="icon" id="dNext" aria-label="Día siguiente">${ic('right')}</button></div></div>
  ${L === 'zh' ? bookBanner() : ''}
  ${(() => { const due = dueIds(L).length; return onToday && due >= Math.max(40, t.per * 2) ? `<div class="card" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><p class="small" style="margin:0;flex:1;min-width:220px"><b>Tienes ${due} repasos pendientes.</b> Ponte al día antes de sumar palabras nuevas: cada palabra nueva trae más repasos en los próximos días y así no se te acumulan.</p><button class="btn sm pri" data-go="repasar">Ir a Repasar</button></div>` : ''; })()}
  <div class="sess"><span class="small mute">${got} de ${dw.length} en repaso${waiting ? ` · luego ${waiting} de tu lista` : ''}</span><div class="meter jade"><i style="width:${dw.length ? 100 * got / dw.length : 0}%"></i></div></div>
  <div class="words" id="wl">${dw.map((x, i) => `${extra.length && i === base.length ? `<div class="wsep"><b>Tus palabras de hoy</b><span class="small mute">De tu lista. Las del ${L === 'zh' ? 'HSK' : 'inglés'} de hoy ya están.</span></div>` : ''}<button class="w ${card(x.id) ? 'done' : ''} ${i === selW ? 'sel' : ''}" data-i="${i}">${L === 'zh' ? `${zhBlock(x.h, x.py, 'h', '', 'small')}` : `<div class="en">${esc(x.h)}</div>`}<div class="m">${esc(x.m)}</div></button>`).join('') || '<p class="mute">Esta lista está vacía. Elige otra en Ajustes.</p>'}</div>
  ${w ? `<div class="detail">
    <div class="card">
      ${L === 'zh' ? `${zhBlock(w.h, w.py, 'bigh', '', 'bigpy')}<div class="mini" id="minis">${[...w.h].filter(isHan).map(c => `<div data-c="${esc(c)}" title="Ver trazos"></div>`).join('')}</div><p class="xs mute" style="text-align:center">Toca un carácter para ver el orden de trazos.</p>`
        : `<div class="bigen" style="margin:24px 0 8px">${esc(w.h)}</div>`}
      <div class="row" style="justify-content:center;margin-top:10px"><button class="btn" id="sp1">${ic('vol')}Escuchar</button><button class="btn" id="sp2">${ic('slow')}Lento</button></div>
      ${w.s ? `<div class="ctx ${L === 'zh' ? 'hz' : ''}" style="margin-top:12px">${hlSent(w.s, w.h, L)}</div>${w.st ? `<p class="small mute" style="text-align:center;margin:4px 0 0">${esc(w.st)}</p>` : ''}` : ''}
      <div style="display:flex;justify-content:center">${extLinks(w)}</div>
    </div>
    ${L === 'zh' ? `<div class="card" id="zhInfo"><div class="eyebrow">Carácter por carácter</div><div id="zhChars" class="small mute">Cargando…</div><div class="eyebrow" style="margin-top:14px">Ejemplos</div><div id="zhEx" class="small mute">Cargando…</div></div>` : ''}
    <div class="card">
      <div class="eyebrow">Significado</div>${/buscar en pleco/i.test(w.m) ? `<p class="small mute" style="margin-top:4px">Tu lista no trae el significado de esta palabra. Búscalo con el enlace del diccionario y escríbelo aquí; se usará en toda la app.</p><div class="row"><input type="text" id="myMean" placeholder="Significado" style="flex:1"><button class="btn sm" id="saveMean">Guardar</button></div>` : `<p style="font-size:19px;font-weight:600;margin-top:4px">${esc(w.m)}</p>`}
      <label for="myMn">${ic('bulb', 'width:16px;height:16px;vertical-align:-3px')} Mi truco para recordarla</label>
      <textarea id="myMn" style="min-height:64px" placeholder="${L === 'zh' ? 'Ej.: 休 = persona 亻 apoyada en un árbol 木 → descansar' : 'Ej.: “fathom” suena a “fondo”: llegar al fondo de algo'}">${esc(S.mn[w.id] || '')}</textarea>
      <div class="row" style="margin-top:8px"><button class="btn sm" id="aiMn">${ic('spark')}Sugerir truco con IA</button><button class="btn sm" id="aiEx">${ic('spark')}${L === 'zh' ? 'Explicación completa' : 'Explain + examples'}</button></div>
      <div class="ai" id="aiOut"></div>
      <label for="myS">${ic('pen', 'width:16px;height:16px;vertical-align:-3px')} Tu oración con esta palabra</label>
      <textarea id="myS" placeholder="${L === 'zh' ? '用这个词写一句话…' : 'Write your own sentence…'}">${esc(S.notes[w.id] || '')}</textarea>
      <div class="row" style="margin-top:8px"><button class="btn sm" id="aiFix">${ic('spark')}Corregir mi oración</button></div>
      <div class="ai" id="aiFixOut"></div>
      ${L === 'zh' && [...w.h].some(isHan) ? `<div class="wrstep" style="margin-top:16px;padding-top:14px;border-top:1px solid var(--line)"><div class="eyebrow">${ic('brush', 'width:16px;height:16px;vertical-align:-3px')} Escríbela</div><p class="small mute" id="lwinfo" style="margin:4px 0 8px">${lwDone[w.id] ? '¡Hecho! Ya la escribiste de memoria. Puedes repetir si quieres.' : 'Primero calca cada carácter con la guía y luego escríbelo de memoria. Así se fija la forma.'}</p><div class="box" id="lbox" hidden>${gridSVG()}<div class="hw" id="lhw"></div></div><div class="row" style="justify-content:center;margin-top:8px"><button class="btn sm ${lwDone[w.id] ? '' : 'pri'}" id="lwGo">${ic('brush')}${lwDone[w.id] ? 'Repetir' : 'Empezar a escribir'}</button>${lwDone[w.id] ? '' : '<button class="btn sm ghost" id="lwSkip">Saltar</button>'}</div></div>` : ''}
      ${recallOn() && !card(w.id) && !rcDone[w.id] ? `<p class="small mute" style="margin:16px 0 0">${ic('pen', 'width:14px;height:14px;vertical-align:-2px')} Antes de pasar, la escribirás de memoria y dirás qué significa.</p>` : ''}
      <div class="row" style="margin-top:16px">${card(w.id) ? `<span class="tag jade">${ic('check', 'width:14px;height:14px')} En tu repaso</span>` : `<button class="btn pri" id="toSrs">${ic('plus')}Aprendida: pasar a repaso</button><button class="btn" id="known">Ya la sabía</button>`}<span class="sp"></span><button class="btn ghost" id="nextW">Siguiente ${ic('right')}</button></div>
    </div>
  </div>` : ''}`;
  bindBookBanner();
  $('#dPrev').onclick = () => { learnDay = Math.max(1, learnDay - 1); selW = 0; rAprender(); };
  $('#dNext').onclick = () => { learnDay = Math.min(maxDay(L), learnDay + 1); selW = 0; rAprender(); };
  $('#wl').onclick = e => { const b = e.target.closest('.w'); if (b) { selW = +b.dataset.i; rAprender(); const d = $('.detail'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); speak(dw[selW].h, L); } };
  if (!w) return;
  $('#sp1').onclick = () => speak(w.h, L); $('#sp2').onclick = () => speak(w.h, L, true);
  if (L === 'zh') ensureStrokes([...w.h].filter(isHan)).then(() => $$('#minis div').forEach(el => { const c = el.dataset.c; const wr = makeWriter(el, c, 90, { showCharacter: true }); const d = window.STROKES && STROKES[c]; if (d) el.insertAdjacentHTML('beforeend', `<span>${d.strokes.length} trazos</span>`); el.onclick = () => wr && wr.animateCharacter(); }));
  if (L === 'zh' && /buscar en pleco/i.test(w.m)) loadDict(w.h).then(() => { const c = cedGet(w.h); if (c && view === 'aprender') { S.mean[w.id] = c[0][1]; save(); searchIdx = null; rAprender(); } });
  const sm = $('#saveMean'); if (sm) sm.onclick = () => { const v = $('#myMean').value.trim(); if (!v) return; S.mean[w.id] = v; save(); searchIdx = null; rAprender(); };
  $('#myS').oninput = e => { S.notes[w.id] = e.target.value; save(); };
  $('#myMn').oninput = e => { S.mn[w.id] = e.target.value; save(); };
  const who = L === 'zh' ? `la palabra china ${w.h} (${w.py}), significado: ${w.m}` : `the English word or expression "${w.h}" (meaning in Spanish: ${w.m})`;
  $('#aiMn').onclick = e => aiInto($('#aiOut'), [{ role: 'user', content: `Dame un truco de memoria breve y visual para recordar ${who}. ${L === 'zh' ? 'Separa los componentes o radicales de cada carácter, crea una pequeña historia con ellos y una ayuda para el tono.' : 'Use a vivid image or sound-alike in Spanish, plus one short example sentence.'} Máximo 6 líneas.` }], e.currentTarget);
  $('#aiEx').onclick = e => aiInto($('#aiOut'), [{ role: 'user', content: L === 'zh' ? `Explica ${who} con esta estructura fija: 1) pinyin completo; 2) traducción al español y al inglés; 3) desglose carácter por carácter con pinyin de cada uno; 4) significado de cada bloque o palabra; 5) contexto de uso (coloquial, formal o de internet); 6) dos oraciones naturales de nivel ${levelName('zh', t.level)} con pinyin y traducción.` : `Explain ${who}: simple English definition, Spanish translation, register (formal/informal), common collocations, and two natural example sentences with Spanish translation.` }], e.currentTarget);
  $('#aiFix').onclick = e => { const s = $('#myS').value.trim(); if (!s) { toast('Escribe primero tu oración.'); return; } aiInto($('#aiFixOut'), [{ role: 'user', content: `Corrige mi oración usando ${who}: "${s}". Di si es natural, muestra la versión corregida${L === 'zh' ? ' con pinyin' : ''}, explica cada error en una línea y da una alternativa más natural.` }], e.currentTarget); };
  const gate = fn => () => { if (!recallOn() || card(w.id) || rcDone[w.id]) return fn(false); recallDlg(w, f => fn(f)); };
  const ts = $('#toSrs'); if (ts) ts.onclick = gate(() => { addCard(w.id); toast('Lista. Ya está en Repasar para que la recuerdes.'); selW = Math.min(selW + 1, dw.length - 1); if (onToday && !baseDone && base.every(x => card(x.id)) && myBatch(L).length) { selW = base.length; toast('Terminaste las de hoy. Siguen tus palabras.'); } render(); });
  const kn = $('#known'); if (kn) kn.onclick = gate(failed => { if (failed) { addCard(w.id); toast('Como fallaste al recordarla, la puse en repaso normal.'); } else addCard(w.id, true); selW = Math.min(selW + 1, dw.length - 1); if (onToday && !baseDone && base.every(x => card(x.id)) && myBatch(L).length) { selW = base.length; toast('Terminaste las de hoy. Siguen tus palabras.'); } render(); });
  $('#nextW').onclick = gate(() => { selW = (selW + 1) % dw.length; rAprender(); });
  const lg = $('#lwGo'); if (lg) lg.onclick = () => learnWrite(w);
  if (L === 'zh') { zhCharsInto($('#zhChars'), w); exInto($('#zhEx'), w, 3); }
  const lsk = $('#lwSkip'); if (lsk) lsk.onclick = () => { lwDone[w.id] = 'skip'; $('#lwinfo').textContent = 'Saltaste la escritura. Volverá en tus repasos.'; lsk.remove(); };
}
/* Escribir dentro de Aprender: por cada carácter, calcar con guía y luego de memoria */
const lwDone = {};
function learnWrite(w) {
  const chars = [...w.h].filter(isHan), box = $('#lbox'), info = $('#lwinfo'); if (!box || !chars.length) return;
  box.hidden = false; const sk = $('#lwSkip'); if (sk) sk.remove();
  let k = 0, guide = true, miss = 0;
  ensureStrokes(chars).then(() => {
    const size = box.clientWidth || 280;
    const step = () => {
      if (!$('#lbox')) return;
      if (k >= chars.length) { lwDone[w.id] = true; logAdd('s', chars.length); info.textContent = miss ? `Listo. Lo escribiste de memoria con ${miss} errores; repite si quieres dejarlo limpio.` : '¡Perfecto! Lo escribiste de memoria sin errores.'; if (!miss) confetti(); const g = $('#lwGo'); if (g) { g.classList.remove('pri'); g.lastChild.textContent = 'Repetir'; } speak(w.h, 'zh'); return; }
      const c = chars[k], tag = chars.length > 1 ? `Carácter ${k + 1} de ${chars.length} (${c}): ` : '';
      info.textContent = tag + (guide ? 'cálcalo siguiendo el contorno.' : 'ahora escríbelo de memoria. Tras 3 fallos verás una pista.');
      const wr = makeWriter($('#lhw'), c, size, { showOutline: guide }); if (!wr) { k++; guide = true; return step(); }
      wr.quiz({ showHintAfterMisses: guide ? 1 : 3, onMistake: () => { if (!guide) miss++; }, onComplete: () => { if (guide) guide = false; else { k++; guide = true; } setTimeout(step, 450); } });
    };
    step();
  });
}

/* ===== REPASAR ===== */
function zhPool(w) { const lv = w.level === 'mia' ? (S.tracks.zh.level === 'mia' ? '4' : S.tracks.zh.level) : w.level; return [...list('zh', lv).map((r, i) => mk('zh', lv, i, r)), ...mineRows('zh')].filter(x => x.h); }
let rv = null; // sesión actual
function rRepasar() {
  const L = S.lang, ids = dueIds(L);
  if (!rv || rv.lang !== L) rv = { lang: L, done: 0, ok: 0, cur: null, undo: null };
  if (!rv.cur || !S.srs[rv.cur.id] || S.srs[rv.cur.id].d > Date.now()) { rv.cur = ids.length ? { id: ids[0], shown: false, mode: null, sug: 0 } : null; }
  const el = $('#v-repasar');
  const undoBtn = rv.undo ? `<button class="btn sm ghost" id="qundo">${ic('undo')}Deshacer</button>` : '';
  if (!rv.cur) {
    const next = Object.keys(S.srs).filter(k => k.startsWith(L + '|')).map(k => S.srs[k].d).sort((a, b) => a - b)[0];
    el.innerHTML = `<div class="head"><h1 class="sp">Repasar</h1>${undoBtn}</div><div class="card empty"><div class="hz">好</div><h2 style="margin-top:12px">No tienes repasos pendientes</h2><p class="mute">${rv.done ? `Hiciste ${rv.done} ${rv.done === 1 ? 'repaso' : 'repasos'} y acertaste ${Math.round(100 * rv.ok / rv.done)}%. ` : ''}${next ? 'El próximo vence ' + new Date(next).toLocaleString('es', { weekday: 'long', hour: '2-digit', minute: '2-digit' }) + '.' : 'Pasa palabras a repaso desde Aprender.'}</p><div class="row" style="justify-content:center"><button class="btn pri" data-go="aprender">Aprender palabras nuevas</button><button class="btn" data-go="practicar">Practicar</button></div></div>`;
    if (rv.done && !rv.cele) { rv.cele = true; confetti(); }
    const tN = S.tracks[L], leftN = tN.level === 'mia' ? 0 : dayWords(L, tN.day).filter(x => !card(x.id)).length;
    if (leftN) { const pb = el.querySelector('.empty [data-go="aprender"]'); if (pb) pb.textContent = `Seguir con las ${leftN} nuevas del Día ${tN.day}`; }
    if (rv.done && leftN && !rv.toNew) { rv.toNew = true; setTimeout(() => { if (view === 'repasar' && !$('#dlg').open) { learnDay = null; selW = 0; toast(`Repasos listos. Ahora las ${leftN} palabras nuevas del Día ${tN.day}.`, 4000); go('aprender'); } }, 1800); }
    bindUndo(); return;
  }
  const w = wordById(rv.cur.id); if (!w) { delete S.srs[rv.cur.id]; save(); rv.cur = null; return rRepasar(); }
  const c = S.srs[w.id];
  if (!rv.cur.mode) {
    const n = c.r + c.l, han = [...w.h].some(isHan);
    let m;
    if (L === 'zh') {
      /* En chino, cada dos repasos uno es escribir de memoria (carácter por carácter) */
      const others = recallOn() ? (w.s ? ['recordar', 'sentido', 'frase', 'pinyin', 'oir'] : ['recordar', 'sentido', 'pinyin', 'oir']) : (w.s ? ['ver', 'frase', 'pinyin', 'oir'] : ['ver', 'pinyin', 'oir']);
      m = han && n % 2 === 1 ? 'escribir' : others[(Math.floor(n / 2) + w.i) % others.length];
    } else { const modes = recallOn() ? ['producir', 'sentido', 'oir'] : ['ver', 'producir', 'oir']; m = modes[(n + w.i) % modes.length]; }
    rv.cur.mode = n === 0 ? (recallOn() ? (L === 'zh' ? 'recordar' : 'producir') : 'ver') : m;
  }
  const mode = rv.cur.mode, shown = rv.cur.shown;
  const label = { ver: L === 'zh' ? '¿Cómo se lee y qué significa?' : 'What does it mean?', pinyin: 'Escribe el pinyin (con números o tildes: ban4 o bàn)', oir: L === 'zh' ? 'Escucha y elige la palabra' : 'Listen and type what you hear', escribir: 'Escribe los caracteres con sus trazos', producir: w.s ? 'Complete the sentence' : 'Write the English word or expression', frase: '¿Qué palabra falta en tu frase?', recordar: 'Escribe la palabra: caracteres o pinyin con tonos', sentido: L === 'zh' ? '¿Qué significa? Escríbelo en español o inglés' : 'What does it mean? Escríbelo en español o inglés' }[mode];
  let q = '';
  if (mode === 'ver' || mode === 'pinyin' || mode === 'sentido') q = (L === 'zh' ? `<div class="bigh hz">${esc(w.h)}</div>` : `<div class="bigen">${esc(w.h)}</div>`) + (shown ? '' : ctxHTML(w));
  if (mode === 'sentido' && L === 'zh' && !shown) loadDict(w.h).catch(() => {});
  if (mode === 'recordar') q = (w.s ? ctxHTML(w, 'cloze') : '') + `<p style="font-size:${w.s ? 18 : 22}px;max-width:640px;font-weight:600">${esc(w.m)}</p>` + (shown ? '' : `<button class="btn sm" id="qhint">${ic('vol')}Pista: escuchar</button>`);
  if (mode === 'frase') q = ctxHTML(w, 'cloze') + (w.m ? `<p class="mute" style="margin:0">${esc(w.m)}</p>` : '');
  if (mode === 'producir') q = (w.s ? ctxHTML(w, 'cloze') : '') + `<p style="font-size:${w.s ? 17 : 22}px;max-width:640px;font-weight:600">${esc(w.m)}</p>`;
  if (mode === 'escribir') q = `<p style="font-size:20px;margin:0">${pyHTML(w.py)}</p><p class="mute">${esc(w.m)}</p><div class="box" id="qbox">${gridSVG()}<div class="hw" id="qhw"></div></div><p class="small mute" id="qinfo"></p>`;
  if (mode === 'oir') q = `<button class="mic" id="qplay" style="background:var(--ink);color:var(--bg);box-shadow:none" aria-label="Escuchar">${ic('vol')}</button>`;
  let inp = '';
  const tin = (ph, w2) => `<input type="text" id="qin" autocomplete="off" autocapitalize="off" spellcheck="false" style="max-width:${w2}px;text-align:center;font-size:20px" placeholder="${ph}">`;
  if (!shown && mode === 'pinyin') inp = tin('pinyin', 340);
  if (!shown && mode === 'producir') inp = tin('English', 420);
  if (!shown && mode === 'recordar') inp = tin('汉字 o pinyin: ban4 / bàn', 360);
  if (!shown && mode === 'sentido') inp = tin('Significado', 420);
  if (!shown && mode === 'oir' && L === 'en') inp = tin('Type it', 420);
  if (!shown && (mode === 'oir' || mode === 'frase') && L === 'zh') { const pool = zhPool(w).filter(x => x.h !== w.h && x.h.length === w.h.length); const opts = [w]; while (opts.length < 4 && pool.length) opts.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]); opts.sort(() => Math.random() - .5); inp = `<div class="opts" id="qopts">${opts.map(o => `<button class="hz" data-h="${esc(o.h)}">${esc(o.h)}</button>`).join('')}</div>`; }
  const conf = rv.cur.fail ? confusedWith(w, rv.cur.typed) : null;
  const leech = c.l >= LEECH ? `<div style="text-align:left;max-width:640px;margin:12px auto 0;padding:12px 14px;border-radius:14px;background:var(--card2);border:1px solid var(--line)"><p class="small" style="margin:0 0 8px"><b>Esta palabra se te resiste:</b> la has fallado ${c.l} veces. Repetirla igual no basta; un truco nuevo o compararla con la que confundes ayuda más.</p><button class="btn sm" id="qleech">${ic('spark')}${S.mn[w.id] ? 'Otro truco con IA' : 'Crear un truco con IA'}</button><div class="ai" id="qleechOut"></div><div class="row" id="qleechSave" hidden style="margin-top:8px"><button class="btn sm pri" id="qleechKeep">Guardar como mi truco</button></div></div>` : '';
  const ans = `<div class="answer">${rv.cur.typed ? `<p class="small mute" style="margin:0 0 6px">Escribiste: ${esc(rv.cur.typed)}</p>` : ''}${L === 'zh' ? `${zhBlock(w.h, w.py, '', 'font-size:52px;line-height:1.1', '', 'font-size:24px')}` : `<div style="font-size:32px;font-weight:800">${esc(w.h)}</div>`}<p style="max-width:640px;margin:8px auto;font-size:17px">${esc(w.m)}</p>${S.mn[w.id] ? `<p class="small" style="max-width:640px;margin:0 auto 6px">${ic('bulb', 'width:14px;height:14px;vertical-align:-2px')} ${esc(S.mn[w.id])}</p>` : ''}${S.notes[w.id] ? `<p class="small mute" style="max-width:640px;margin:0 auto">Tu oración: ${esc(S.notes[w.id])}</p>` : ''}${w.s ? `<div class="ctx ${L === 'zh' ? 'hz' : ''}" style="margin:10px auto 0">${hlSent(w.s, w.h, L)}</div>${w.st ? `<p class="small mute" style="max-width:640px;margin:4px auto 0">${esc(w.st)}</p>` : ''}` : ''}<div class="row" style="justify-content:center;margin-top:8px"><button class="btn sm" id="qsp">${ic('vol')}Escuchar</button>${w.s ? `<button class="btn sm" id="qss">${ic('vol')}Frase</button>` : ''}</div>${L === 'zh' && !w.s ? '<div id="qex" style="max-width:640px;margin:10px auto 0;text-align:left"></div>' : ''}${confHTML(w, conf)}${leech}</div>`;
  const total = rv.done + ids.length;
  el.innerHTML = `<div class="head"><h1 class="sp">Repasar</h1>${undoBtn}</div>
  <div class="sess"><span class="small mute">${rv.done} de ${total}</span><div class="meter"><i style="width:${total ? 100 * rv.done / total : 0}%"></i></div><span class="tag">${ids.length} pendientes</span></div>
  <div class="card flash">
    <span class="tag red">${esc(label)}</span>${q}${inp}
    ${shown ? ans : `<button class="btn pri" id="qshow" style="min-width:180px">${mode === 'escribir' ? 'Mostrar respuesta' : 'Comprobar'}</button>`}
  </div>
  ${shown && rv.cur.ask ? `<div class="card" style="text-align:center"><p style="margin:0 0 10px">No supe si tu respuesta coincide. ¿La sabías?</p><div class="row" style="justify-content:center"><button class="btn" id="qno">No la sabía</button><button class="btn pri" id="qyes">Sí, la sabía</button></div></div>` : ''}
  ${shown && !rv.cur.ask ? `${rv.cur.fail ? `<p class="small" style="color:var(--bad);text-align:center;margin:12px 0 0">Fallaste, así que cuenta como “Otra vez” y vuelve en 10 minutos. <button class="btn sm ghost" id="qwrong">Mi respuesta era correcta</button></p>` : ''}<div class="grades">${[[1, 'Otra vez'], [2, 'Difícil'], [3, 'Bien'], [4, 'Fácil']].map(([g, n]) => `<button data-g="${g}" class="${rv.cur.sug === g ? 'sug' : ''}" ${rv.cur.fail && g > 1 ? 'disabled' : ''}>${n}<small>${preview(w.id, g)}</small></button>`).join('')}</div>` : ''}
  <p class="xs mute" style="margin-top:14px">Califica con honestidad: “Otra vez” la trae en 10 minutos; “Bien” la aleja según cuánto la recuerdas. Atajos: <span class="kbd">Espacio</span> comprobar, <span class="kbd">1</span>–<span class="kbd">4</span> calificar, <span class="kbd">Z</span> deshacer.</p>`;
  const show = (sug) => { rv.cur.shown = true; if (sug) rv.cur.sug = sug; if (L === 'zh' || mode !== 'producir') speak(w.h, L); rRepasar(); };
  if (!shown) {
    const qin = $('#qin'); if (qin) { qin.focus(); qin.onkeydown = e => { if (e.key === 'Enter') $('#qshow').click(); }; }
    $('#qshow').onclick = () => {
      const typed = $('#qin') ? $('#qin').value.trim() : '';
      if ((mode === 'recordar' || mode === 'sentido') && !typed) { toast(mode === 'sentido' ? 'Escribe lo que crees que significa.' : 'Escribe la palabra primero.'); return; }
      if (typed) rv.cur.typed = typed;
      if (mode === 'pinyin') { const ok = normPyInput(typed) === pyNum(w.py).replace(/5/g, ''); toast(ok ? '¡Correcto!' : 'No exacto: ' + w.py); if (!ok && recallOn()) rv.cur.fail = true; return show(ok ? 3 : 1); }
      if (mode === 'recordar' || mode === 'producir' || (mode === 'oir' && L === 'en')) { const r = checkWord(w, typed); toast(r === 'ok' ? '¡Correcto!' : r === 'casi' ? (L === 'zh' ? 'Casi: revisa los tonos' : 'Casi: revisa cómo se escribe') : 'No era esa'); if (r === 'no' && recallOn()) rv.cur.fail = true; return show(r === 'ok' ? 3 : r === 'casi' ? 2 : 1); }
      if (mode === 'sentido') { if (checkMeaning(w, typed) === 'ok') { toast('¡Bien!'); return show(3); } rv.cur.ask = true; return show(0); }
      show(mode === 'escribir' ? (rv.cur.miss === undefined ? 0 : rv.cur.miss === 0 ? 3 : rv.cur.miss < 4 ? 2 : 1) : 0);
    };
  }
  if (mode === 'oir') { const p = $('#qplay'); if (p) { p.onclick = () => speak(w.h, L); if (!shown) setTimeout(() => speak(w.h, L), 250); } }
  const qo = $('#qopts'); if (qo) qo.onclick = e => { const b = e.target.closest('button'); if (!b) return; const ok = b.dataset.h === w.h; b.classList.add(ok ? 'ok' : 'bad'); if (!ok && recallOn()) rv.cur.fail = true; if (!ok) $$('#qopts button').find(x => x.dataset.h === w.h).classList.add('ok'); setTimeout(() => show(ok ? 3 : 1), 700); };
  if (mode === 'escribir' && !shown) {
    const chars = [...w.h].filter(isHan); let k = 0, miss = 0;
    ensureStrokes(chars).then(() => {
      const box = $('#qhw'); if (!box) return; const size = box.clientWidth || 280;
      const next = () => {
        if (k >= chars.length) { rv.cur.miss = miss; $('#qinfo').textContent = miss ? `Terminaste con ${miss} errores.` : '¡Perfecto, sin errores!'; logAdd('s', chars.length); setTimeout(() => show(miss === 0 ? 3 : miss < 4 ? 2 : 1), 600); return; }
        $('#qinfo').textContent = `Carácter ${k + 1} de ${chars.length}. Tras 3 fallos verás una pista.`;
        const wr = makeWriter(box, chars[k], size, { showOutline: false });
        if (!wr) return; wr.quiz({ showHintAfterMisses: 3, onMistake: () => miss++, onComplete: () => { k++; setTimeout(next, 400); } });
      }; next();
    });
  }
  const qsp = $('#qsp'); if (qsp) qsp.onclick = () => speak(w.h, L);
  const qh = $('#qhint'); if (qh) qh.onclick = () => speak(w.h, L);
  if (shown) bindConf($('#v-repasar .answer'), w, conf);
  const ql = $('#qleech'); if (ql) ql.onclick = async e => { const who = L === 'zh' ? `la palabra china ${w.h} (${w.py}), que significa: ${w.m}` : `the English word "${w.h}" (en español: ${w.m})`; const t = await aiInto($('#qleechOut'), [{ role: 'user', content: `Llevo ${c.l} fallos con ${who}. Dame un truco de memoria nuevo, muy visual y corto (máximo 4 líneas)${L === 'zh' ? ', usando los componentes de cada carácter y una ayuda para el tono' : ', con una imagen o una palabra parecida en español'}. Si suele confundirse con otra palabra parecida, di cuál y cómo distinguirlas en una línea.` }], e.currentTarget); if (t) { $('#qleechSave').hidden = false; $('#qleechKeep').onclick = () => { S.mn[w.id] = t.replace(/[*#_`]/g, '').trim().slice(0, 600); save(); toast('Guardado. Lo verás cada vez que salga esta palabra.'); $('#qleechSave').hidden = true; }; } };
  const qy = $('#qyes'); if (qy) qy.onclick = () => { rv.cur.ask = false; rv.cur.sug = 3; rRepasar(); };
  const qn = $('#qno'); if (qn) qn.onclick = () => { rv.cur.ask = false; rv.cur.sug = 1; rv.cur.fail = true; rRepasar(); };
  const qwr = $('#qwrong'); if (qwr) qwr.onclick = () => { rv.cur.fail = false; rv.cur.sug = 2; rRepasar(); };
  const qss = $('#qss'); if (qss) qss.onclick = () => speak(w.s, L);
  const qex = $('#qex'); if (qex) exInto(qex, w, 1);
  $$('.grades button').forEach(b => b.onclick = () => {
    const g = +b.dataset.g; if (b.disabled) return; rv.undo = { id: w.id, prev: Object.assign({}, S.srs[w.id]), g, day: todayKey() };
    grade(w.id, g); rv.done++; if (g >= 3) rv.ok++; rv.cur = null; render();
  });
  bindUndo();
}
function bindUndo() {
  const u = $('#qundo'); if (!u) return;
  u.onclick = () => {
    const x = rv.undo; if (!x) return; S.srs[x.id] = x.prev; const l = S.log[x.day];
    if (l) { l.r = Math.max(0, (l.r || 0) - 1); if (x.g >= 3) l.ok = Math.max(0, (l.ok || 0) - 1); }
    rv.done = Math.max(0, rv.done - 1); if (x.g >= 3) rv.ok = Math.max(0, rv.ok - 1);
    rv.cur = { id: x.id, shown: false, mode: null, sug: 0 }; rv.undo = null; save(); toast('Calificación deshecha.'); render();
  };
}

/* ===== PRACTICAR ===== */
let prTab = null;
function rPracticar() {
  const L = S.lang;
  const tabs = L === 'zh' ? [['leer', 'Leer', 'book'], ['trazos', 'Trazos', 'brush'], ['tonos', 'Tonos', 'wave'], ['hablar', 'Pronunciar', 'mic'], ['parejas', 'Parejas', 'grid']] : [['leer', 'Leer', 'book'], ['hablar', 'Pronunciar', 'mic'], ['parejas', 'Parejas', 'grid']];
  if (!tabs.some(t => t[0] === prTab)) prTab = tabs[0][0];
  $('#v-practicar').innerHTML = `<div class="head"><div class="sp"><div class="eyebrow">Usa lo que aprendiste</div><h1>Practicar</h1></div></div>
  <div class="subtabs" id="ptabs">${tabs.map(([k, n, i]) => `<button data-t="${k}" aria-pressed="${k === prTab}">${ic(i)}${n}</button>`).join('')}</div>
  <div id="pbody"></div>`;
  $('#ptabs').onclick = e => { const b = e.target.closest('button'); if (b) { prTab = b.dataset.t; if (recState) recState.stop(); rPracticar(); } };
  { const pt = $('#ptabs'), on = pt.querySelector('[aria-pressed="true"]'); if (on && pt.scrollWidth > pt.clientWidth) pt.scrollLeft = Math.max(0, on.offsetLeft - pt.offsetLeft - (pt.clientWidth - on.offsetWidth) / 2); }
  ({ leer: pLeer, trazos: pTrazos, tonos: pTonos, hablar: pHablar, parejas: pParejas })[prTab]();
}
/* Practicar usa solo palabras que ya estudiaste (están en tu repaso), las más recientes primero */
function practicePool(lang, n) {
  const all = Object.keys(S.srs).filter(k => k.startsWith(lang + '|')).reverse().slice(0, 120).map(wordById).filter(Boolean), seen = new Set(), out = [];
  for (const w of all) if (!seen.has(w.h)) { seen.add(w.h); out.push(w); }
  return n ? out.slice(0, n) : out;
}

/* ----- Leer: lectura corta a tu nivel con tus palabras; toca una palabra para verla y guardarla ----- */
let rd = null;
function readingWords(L) {
  const pool = practicePool(L), leech = pool.filter(w => isLeech(w.id)), rest = pool.filter(w => !isLeech(w.id)).sort(() => Math.random() - .5);
  return [...leech.slice(0, 3), ...rest].slice(0, 8);
}
function pLeer() {
  const L = S.lang; if (rd && rd.lang !== L) rd = null;
  const topics = L === 'zh' ? ['Vida diaria', 'Universidad', 'Trabajo', 'Viajes', 'Tecnología', 'Comida', 'Una historia corta', 'Noticias'] : ['Campus life', 'Science', 'Technology', 'Work and careers', 'Health', 'Society', 'A short story', 'History'];
  $('#pbody').innerHTML = `<div class="card"><p class="small mute" style="margin:0 0 10px">Una lectura corta a tu nivel que usa palabras que estás repasando. Toca cualquier palabra para ver ${L === 'zh' ? 'su pinyin y ' : ''}su significado y pasarla a repaso.</p><div class="row" style="flex-wrap:wrap"><select id="rdTopic" style="width:auto;flex:1;min-width:160px">${topics.map(t => `<option ${rd && rd.topic === t ? 'selected' : ''}>${t}</option>`).join('')}</select><button class="btn pri" id="rdGo">${ic('spark')}${rd ? 'Otra lectura' : 'Crear lectura'}</button></div></div><div id="rdOut"></div>`;
  $('#rdGo').onclick = e => makeReading(L, $('#rdTopic').value, e.currentTarget);
  if (rd) drawReading();
}
function parseJSONish(t) { t = String(t || '').replace(/```(json)?/g, '').trim(); try { return JSON.parse(t); } catch (e) { return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } }
async function makeReading(L, topic, btn) {
  const words = readingWords(L).map(w => w.h), out = $('#rdOut'); out.innerHTML = `<div class="card">${SHIM}</div>`; if (btn) btn.disabled = true;
  const lv = levelName(L, S.tracks[L].level);
  const prompt = L === 'zh'
    ? `Escribe una lectura corta en chino simplificado, de 120 a 180 caracteres, de nivel ${lv} (HSK 3.0), sobre "${topic}". ${words.length ? 'Usa de forma natural estas palabras: ' + words.join('、') + '. ' : ''}Usa sobre todo vocabulario de ese nivel. Responde SOLO con JSON válido, sin nada más: {"title":"título en chino","tokens":[["词","cí","significado breve en español"]],"es":"traducción completa al español","q":[["pregunta de comprensión en chino","respuesta breve en chino"]]}. En "tokens" pon el texto completo, palabra por palabra y en orden, con la puntuación como ["，","",""]. Pinyin con tildes. Dos o tres preguntas en "q".`
    : `Write a short reading of 130 to 180 words for a Spanish speaker at ${lv} level, about "${topic}". ${words.length ? 'Use these words naturally: ' + words.join(', ') + '. ' : ''}Respond ONLY with valid JSON and nothing else: {"title":"...","text":"...","gloss":{"word as it appears in the text":"significado breve en español"},"es":"traducción completa al español","q":[["comprehension question","short answer"]]}. In "gloss" include 15 to 30 words above B1 level, including the words listed. Two or three questions in "q".`;
  try {
    const j = parseJSONish(await ai([{ role: 'user', content: prompt }], 'Eres un autor de lecturas graduadas para estudiantes de idiomas. Respondes solo con JSON válido.'));
    if (L === 'zh') { const toks = (j.tokens || []).filter(x => Array.isArray(x) && x[0]).map(x => ({ w: String(x[0]), py: String(x[1] || ''), m: String(x[2] || '') })); if (!toks.length) throw new Error('La IA no devolvió el texto. Prueba otra vez.'); rd = { lang: L, topic, title: String(j.title || ''), toks, es: String(j.es || ''), q: j.q || [], words, py: true }; }
    else { const text = String(j.text || ''); if (!text) throw new Error('La IA no devolvió el texto. Prueba otra vez.'); const g = {}; Object.entries(j.gloss || {}).forEach(([k, v]) => g[k.toLowerCase()] = String(v)); const toks = text.split(/(\s+|[^A-Za-z'’-]+)/).filter(Boolean).map(x => ({ w: x })); rd = { lang: L, topic, title: String(j.title || ''), toks, gloss: g, es: String(j.es || ''), q: j.q || [], words }; }
    logAdd('a'); drawReading();
  } catch (e) { out.innerHTML = `<div class="card">⚠ ${esc(e.message)}</div>`; }
  finally { if (btn) btn.disabled = false; }
}
function rdText() { return rd.toks.map(t => t.w).join(''); }
function rdLookup(t) {
  if (rd.lang === 'zh') { const b = bundledZh().get(t.w); return { h: t.w, py: t.py || (b && b.py) || '', m: t.m || (b && b.m) || '', b }; }
  const k = t.w.toLowerCase().replace(/’/g, "'"), b = bundledEn().get(enKey(k)) || bundledEn().get(enKey(k.replace(/(ies)$/, 'y').replace(/(es|s|ed|ing)$/, '')));
  return { h: t.w, py: '', m: rd.gloss[k] || (b && b.m) || '', b };
}
function drawReading() {
  const L = rd.lang, out = $('#rdOut'); if (!out) return;
  const isW = t => L === 'zh' ? isHan(t.w[0]) : /[A-Za-z]/.test(t.w);
  const tw = new Set(rd.words.map(x => x.toLowerCase()));
  const tok = (t, i) => { if (!isW(t)) return esc(t.w); const lk = rdLookup(t), mk = tw.has(t.w.toLowerCase()) ? ' rdt' : (L === 'en' && rd.gloss[t.w.toLowerCase()] ? ' rdg' : ''); const inner = L === 'zh' && rd.py ? (rubyHTML(t.w, lk.py) || esc(t.w)) : esc(t.w); return `<span class="rdw${mk}" data-k="${i}">${inner}</span>`; };
  out.innerHTML = `<div class="card"><div class="row"><h2 class="sp ${L === 'zh' ? 'hz' : ''}" style="margin:0">${esc(rd.title)}</h2><button class="btn sm" id="rdAll">${ic('vol')}Escuchar</button></div>
  <div class="row" style="margin:8px 0 4px;flex-wrap:wrap">${L === 'zh' ? `<label class="small" style="margin:0"><input type="checkbox" id="rdPy" ${rd.py ? 'checked' : ''}> Pinyin</label>` : ''}<label class="small" style="margin:0"><input type="checkbox" id="rdEs"> Traducción</label><span class="xs mute">Subrayadas: palabras que estás repasando.</span></div>
  <div class="rdtext ${L === 'zh' ? 'hz' : ''}" id="rdText">${rd.toks.map(tok).join('')}</div>
  <div id="rdPop"></div>
  <p class="small mute" id="rdTr" hidden style="margin-top:12px">${esc(rd.es)}</p>
  ${rd.q.length ? `<div class="eyebrow" style="margin-top:14px">¿Lo entendiste?</div>${rd.q.map(q => `<details style="margin-top:6px"><summary class="${L === 'zh' ? 'hz' : ''}">${esc(q[0] || '')}</summary><p class="small ${L === 'zh' ? 'hz' : ''}" style="margin:6px 0 0">${esc(q[1] || '')}</p></details>`).join('')}` : ''}</div>`;
  $('#rdAll').onclick = () => speak(rdText(), L);
  const py = $('#rdPy'); if (py) py.onchange = e => { rd.py = e.target.checked; drawReading(); };
  $('#rdEs').onchange = e => $('#rdTr').hidden = !e.target.checked;
  $('#rdText').onclick = e => { const el = e.target.closest('.rdw'); if (!el) return; $$('.rdw.on').forEach(x => x.classList.remove('on')); el.classList.add('on'); rdPop(rd.toks[+el.dataset.k]); };
}
function rdPop(t) {
  const L = rd.lang, lk = rdLookup(t), pop = $('#rdPop'); speak(t.w, L);
  const id = lk.b ? idOf(L, lk.b.lv, lk.b.i) : null, inRev = id && card(id);
  const full = rdText(), seps = L === 'zh' ? /[^。！？]*[。！？]?/g : /[^.!?]*[.!?]?/g;
  const sent = (full.match(seps) || []).find(x => x.includes(t.w)) || '';
  pop.innerHTML = `<div class="rdpop"><div class="row"><div class="sp">${L === 'zh' ? `<span class="hz" style="font-size:28px;font-weight:700">${esc(t.w)}</span> ${pyHTML(lk.py)}` : `<b style="font-size:22px">${esc(t.w)}</b>`}<div style="margin-top:2px">${esc(lk.m) || '<span class="mute small">Sin significado guardado.</span>'}</div>${lk.b ? `<div class="xs mute">${L === 'zh' ? 'HSK ' + esc(lk.b.lv) : esc(levelName('en', lk.b.lv))}</div>` : ''}</div><button class="icon" id="rdPx" aria-label="Cerrar">${ic('x')}</button></div>
  <div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="btn sm" id="rdPs">${ic('vol')}Escuchar</button>${inRev ? `<span class="tag jade">${ic('check', 'width:14px;height:14px')} En tu repaso</span>` : `<button class="btn sm pri" id="rdPadd">${ic('plus')}Pasar a repaso</button>`}${L === 'en' ? `<a class="small" href="https://dictionary.cambridge.org/search/direct/?datasetsearch=english-spanish&q=${encodeURIComponent(t.w)}" target="_blank" rel="noopener">Cambridge</a>` : `<a class="small" href="https://www.mdbg.net/chinese/dictionary?wdqb=${encodeURIComponent(t.w)}" target="_blank" rel="noopener">MDBG</a>`}</div></div>`;
  $('#rdPx').onclick = () => { pop.innerHTML = ''; $$('.rdw.on').forEach(x => x.classList.remove('on')); };
  $('#rdPs').onclick = () => speak(t.w, L);
  const ad = $('#rdPadd'); if (ad) ad.onclick = () => { if (id) addCard(id); else saveMined(L, [{ h: L === 'en' ? t.w.toLowerCase() : t.w, py: lk.py, m: lk.m }], sent.trim(), ''); toast('Lista: la verás en Repasar.'); rdPop(t); };
}

/* ----- Trazos ----- */
let trChar = null, trWriter = null;
const needStudy = (what) => `<div class="card empty"><div class="hz">学</div><h2 style="margin-top:12px">Primero estudia algunas palabras</h2><p class="mute">${what} usa solo palabras que ya estudiaste. En Aprender, escríbelas de memoria y pásalas a repaso; luego vuelve aquí.</p><button class="btn pri" data-go="aprender">Ir a Aprender</button></div>`;
function pTrazos() {
  const el = $('#pbody');
  const dw = dayWords('zh').filter(w => card(w.id)); const chars = [...new Set(dw.flatMap(w => [...w.h].filter(isHan)))];
  const recent = [...new Set(practicePool('zh', 40).flatMap(w => [...w.h].filter(isHan)))].filter(c => !chars.includes(c));
  if (!chars.length && !recent.length) { el.innerHTML = needStudy('Trazos'); return; }
  if (!trChar || ![...chars, ...recent].includes(trChar)) trChar = chars[0] || recent[0] || null;
  const wInfo = dw.find(w => w.h.includes(trChar)) || practicePool('zh').find(w => w.h.includes(trChar)) || null;
  el.innerHTML = `<p class="mute">Primero mira la animación, luego trázalo con guía y al final de memoria. Escribir a mano fija la forma del carácter.</p>
  ${chars.length ? `<h3>De las palabras de hoy que ya estudiaste</h3>` : ''}<div class="chips" id="ch1">${chars.map(c => `<button class="chip hz" aria-pressed="${c === trChar}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
  ${recent.length ? `<h3>Repaso reciente</h3><div class="chips" id="ch2">${recent.map(c => `<button class="chip hz" aria-pressed="${c === trChar}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
  <div class="grid2" style="margin-top:10px">
    <div class="card"><div class="box">${gridSVG()}<div class="hw" id="trhw"></div></div><p class="small mute" style="text-align:center;margin:10px 0 0" id="trinfo"></p></div>
    <div class="card">
      ${trChar ? `<div class="row"><div class="hz" style="font-size:72px;line-height:1">${esc(trChar)}</div><div class="sp">${wInfo ? `<div style="font-size:18px">${pyHTML(wInfo.py)} <span class="mute small">en</span> <span class="hz">${esc(wInfo.h)}</span></div><div class="small mute">${esc(wInfo.m)}</div>` : ''}<div class="small mute" id="trn"></div></div></div>` : '<p>Sin caracteres para hoy.</p>'}
      <div class="row" style="margin-top:16px"><button class="btn" id="trA">${ic('play')}Ver animación</button><button class="btn" id="trG">${ic('pen')}Con guía</button><button class="btn pri" id="trM">${ic('brush')}De memoria</button><button class="icon" id="trS" aria-label="Escuchar">${ic('vol')}</button></div>
      <p class="small mute" style="margin-top:14px">Consejo: di el sonido en voz alta mientras escribes. Une lectura, forma y significado en un solo recuerdo.</p>
      <div class="soft" style="margin-top:8px;padding:12px 14px"><b>${today().s || 0}</b> <span class="small mute">caracteres escritos de memoria hoy (meta: 5)</span><div class="meter jade" style="margin-top:6px"><i style="width:${Math.min(100, 20 * (today().s || 0))}%"></i></div></div>
    </div>
  </div>`;
  $$('.chip', el).forEach(b => b.onclick = () => { trChar = b.dataset.c; pTrazos(); });
  if (!trChar) return;
  ensureStrokes([trChar]).then(() => {
    const box = $('#trhw'); if (!box) return; trWriter = makeWriter(box, trChar, box.clientWidth || 280, { showCharacter: true });
    const d = window.STROKES && STROKES[trChar]; if (d && $('#trn')) $('#trn').textContent = d.strokes.length + ' trazos';
    $('#trinfo').textContent = 'Listo. Empieza con la animación.';
  });
  $('#trA').onclick = () => { if (!trWriter) return; trWriter.showOutline(); trWriter.animateCharacter(); $('#trinfo').textContent = 'Mira el orden: de arriba abajo, de izquierda a derecha.'; };
  const quiz = (guide) => { const box = $('#trhw'); trWriter = makeWriter(box, trChar, box.clientWidth || 280, { showOutline: guide }); if (!trWriter) return; let miss = 0; $('#trinfo').textContent = guide ? 'Traza siguiendo el contorno.' : 'Escríbelo de memoria. Tras 3 fallos verás una pista.'; trWriter.quiz({ showHintAfterMisses: guide ? 1 : 3, onMistake: () => miss++, onComplete: () => { $('#trinfo').textContent = miss ? `Completo con ${miss} errores. Repite hasta hacerlo limpio.` : '¡Perfecto!'; if (!guide) { logAdd('s'); if (!miss) confetti(); } speak(trChar, 'zh'); } }); };
  $('#trG').onclick = () => quiz(true); $('#trM').onclick = () => quiz(false); $('#trS').onclick = () => speak(trChar, 'zh');
}

/* ----- Tonos ----- */
const TONE_PATH = { 1: '<path d="M6 8H42"/>', 2: '<path d="M6 24L42 6"/>', 3: '<path d="M6 12C14 28 22 28 30 22S38 10 42 8"/>', 4: '<path d="M6 6L42 26"/>', 5: '<circle cx="24" cy="16" r="3" fill="currentColor"/>' };
const toneSVG = t => `<svg viewBox="0 0 48 30" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true">${TONE_PATH[t]}</svg>`;
const TONE_NAME = { 1: 'alto', 2: 'sube', 3: 'baja-sube', 4: 'cae', 5: 'neutro' };
let tn = null;
function newTone() {
  const pool = practicePool('zh').filter(w => { const s = w.py.split(/\s+/).filter(Boolean); return s.length && s.length === [...w.h].filter(isHan).length && s.length <= 4; });
  if (!pool.length) { tn = null; return; }
  const w = pool[Math.floor(Math.random() * pool.length)];
  tn = { w, syl: w.py.split(/\s+/).filter(Boolean), k: 0, res: [] };
}
function pTonos() {
  if (!tn) newTone();
  const el = $('#pbody');
  if (!tn) { el.innerHTML = needStudy('Tonos'); return; }
  const w = tn.w, chars = [...w.h].filter(isHan), fin = tn.k >= tn.syl.length;
  const acc = [1, 2, 3, 4, 5].map(t => { const a = S.tones[t] || [0, 0]; return [t, a[1] ? Math.round(100 * a[0] / a[1]) : null]; });
  el.innerHTML = `<p class="mute">Escucha la palabra y elige el tono de cada sílaba. Entrenar el oído es la base para pronunciar bien.</p>
  <div class="grid2">
    <div class="card flash">
      <div class="sylls">${tn.syl.map((s, i) => { const r = tn.res[i]; const info = sylInfo(s); return `<div class="syl ${i === tn.k ? 'cur' : ''}"><div class="hz">${esc(chars[i] || '')}</div><div class="p ${r ? 't' + info.tone : ''}">${r ? esc(s) : esc(info.base.replace(/v/g, 'ü'))}</div>${r ? `<div class="xs" style="color:${r.ok ? 'var(--jade)' : 'var(--red)'}">${r.ok ? '✓' : 'elegiste ' + r.pick}</div>` : '<div class="xs mute">?</div>'}</div>`; }).join('')}</div>
      <div class="row" style="justify-content:center"><button class="btn" id="tnP">${ic('vol')}Escuchar</button><button class="btn" id="tnS">${ic('slow')}Lento</button></div>
      ${fin ? `<div class="answer"><p style="font-size:18px;margin-bottom:4px"><b>${tn.res.every(r => r.ok) ? '¡Todos bien!' : 'Casi.'}</b> ${esc(w.m)}</p><button class="btn pri" id="tnN">Siguiente palabra ${ic('right')}</button></div>`
        : `<div class="tones" id="tnB">${[1, 2, 3, 4, 5].map(t => `<button data-t="${t}" class="t${t}">${toneSVG(t)}${t === 5 ? '·' : t}<div class="xs" style="font-weight:600;color:var(--mute)">${TONE_NAME[t]}</div></button>`).join('')}</div><p class="xs mute" style="margin:0">Atajos: teclas 1 a 5.</p>`}
    </div>
    <div class="card">
      <h3>Tu precisión por tono</h3>
      ${acc.map(([t, p]) => `<div class="hbar"><span class="t${t}" style="font-weight:800">${t === 5 ? 'Neutro' : 'Tono ' + t}</span><div class="meter"><i style="width:${p || 0}%;background:var(--t${t})"></i></div><span class="small mute">${p === null ? '—' : p + '%'}</span></div>`).join('')}
      <p class="small mute" style="margin-top:12px">Se usan los tonos del diccionario. En el habla real cambian algunos: dos terceros seguidos (你好 suena ní hǎo), y 一 y 不 según el tono siguiente.</p>
      <p class="small">Hoy entrenaste <b>${today().t || 0}</b> palabras (meta: 5).</p>
    </div>
  </div>`;
  const say = slow => speak(w.h, 'zh', slow);
  $('#tnP').onclick = () => say(); $('#tnS').onclick = () => say(true);
  if (tn.k === 0 && !tn.res.length && !tn.said) { tn.said = true; setTimeout(() => say(), 200); }
  const nb = $('#tnN'); if (nb) nb.onclick = () => { newTone(); pTonos(); };
  const tb = $('#tnB'); if (tb) tb.onclick = e => { const b = e.target.closest('button'); if (b) pickTone(+b.dataset.t); };
}
function pickTone(t) {
  if (!tn || tn.k >= tn.syl.length) return;
  const real = sylInfo(tn.syl[tn.k]).tone, ok = t === real;
  const a = S.tones[real] || [0, 0]; a[1]++; if (ok) a[0]++; S.tones[real] = a;
  tn.res[tn.k] = { ok, pick: t === 5 ? 'neutro' : t }; tn.k++;
  if (tn.k >= tn.syl.length) { logAdd('t'); speak(tn.w.h, 'zh'); } else save();
  pTonos();
}

/* ----- Pronunciar ----- */
let prW = 0, prFree = '';
function pHablar() {
  const L = S.lang, dw = practicePool(L, 15); if (prW >= dw.length) prW = 0;
  const w = dw[prW]; const target = prFree || (w ? w.h : '');
  $('#pbody').innerHTML = `<p class="mute">Escucha, repite en voz alta y mira qué entendió el reconocimiento de voz. Si te entiende, vas bien. ${L === 'zh' ? 'Los tonos van por color: 1 alto, 2 sube, 3 baja y sube, 4 cae.' : ''}</p>
  ${S.ai.geminiKey ? '' : `<div class="soft small" style="padding:10px 14px;margin-bottom:10px">${S.ai.groqKey ? 'Ahora reviso con Groq (Whisper): entiende tus palabras, pero no juzga cada tono.' : 'Sin clave de IA uso el reconocimiento de voz del navegador (Chrome o Edge).'} Para corrección sílaba por sílaba con tonos, agrega una clave gratis de Gemini. <button class="linkish" data-act="settings">Abrir Ajustes</button></div>`}
  ${dw.length ? '' : '<p class="small mute">Aún no has estudiado palabras. Pásalas a repaso en Aprender, o practica una frase propia abajo.</p>'}<div class="chips" id="prc">${dw.map((x, i) => `<button class="chip ${L === 'zh' ? 'hz' : ''}" style="${L === 'en' ? 'font-size:15px' : ''}" aria-pressed="${!prFree && i === prW}" data-i="${i}">${esc(x.h)}</button>`).join('')}</div>
  <div class="grid2">
    <div class="card flash">
      ${!prFree && w && L === 'zh' ? zhBlock(w.h, w.py, 'bigh', target.length > 6 ? 'font-size:clamp(28px,5.5vw,48px)' : '', 'bigpy') : `<div class="${L === 'zh' ? 'bigh hz' : 'bigen'}" style="${target.length > 6 ? 'font-size:clamp(28px,5.5vw,48px)' : ''}">${esc(target)}</div>`}
      <div class="row" style="justify-content:center"><button class="btn" id="pp1">${ic('vol')}Normal</button><button class="btn" id="pp2">${ic('slow')}Lento</button></div>
      <button class="mic" id="pmic" aria-label="Grabar">${ic('mic')}</button>
      <div class="small mute" id="pstate">Toca el micrófono y di la ${prFree ? 'frase' : 'palabra'}.</div>
    </div>
    <div class="card">
      <h3>Resultado</h3><div id="pres" class="mute small">Aún no has grabado.</div>
      ${w && !prFree ? extLinks(w) : ''}
      <label for="pfree">O practica una frase propia (sombra)</label>
      <input type="text" id="pfree" value="${esc(prFree)}" placeholder="${L === 'zh' ? '我今天学了十五个生词。' : 'I knew it all along.'}">
      <div class="row" style="margin-top:8px"><button class="btn sm" id="puse">Usar esta frase</button><button class="btn sm" id="pgen">${ic('spark')}Frase con palabras de hoy</button>${prFree ? '<button class="btn sm ghost" id="pclr">Volver a palabras</button>' : ''}</div>
      <div class="ai" id="pai"></div>
    </div>
  </div>`;
  $('#prc').onclick = e => { const b = e.target.closest('.chip'); if (b) { prW = +b.dataset.i; prFree = ''; pHablar(); speak(dw[prW].h, L); } };
  $('#pp1').onclick = () => speak(target, L); $('#pp2').onclick = () => speak(target, L, true);
  $('#puse').onclick = () => { prFree = $('#pfree').value.trim(); pHablar(); };
  const pc = $('#pclr'); if (pc) pc.onclick = () => { prFree = ''; pHablar(); };
  $('#pgen').onclick = async e => { const t = await aiInto($('#pai'), [{ role: 'user', content: L === 'zh' ? `Escribe UNA oración corta y natural en chino (nivel ${levelName('zh', S.tracks.zh.level)}) que use 2 o 3 de estas palabras: ${dw.map(x => x.h).join('、')}. Responde solo en 3 líneas: la oración en caracteres, el pinyin, y la traducción al español.` : `Write ONE short natural English sentence using 2 or 3 of these: ${dw.map(x => x.h).join(', ')}. Reply in 2 lines only: the sentence, then the Spanish translation.` }], e.currentTarget); if (t) { prFree = t.split('\n').map(s => s.trim()).filter(Boolean)[0].replace(/^[\d.)\-*\s]+/, '').replace(/\*/g, ''); const keep = $('#pai').innerHTML; pHablar(); $('#pai').innerHTML = keep; } };
  let myRec = null;
  const showPron = r => {
    const col = s => s >= 80 ? 'var(--jade)' : s >= 50 ? 'var(--warn)' : 'var(--bad)';
    const mine = `<div class="row" style="gap:6px;margin-top:10px"><button class="btn sm" id="pmine">${ic('vol')}Mi grabación</button><button class="btn sm" id="pgood">${ic('vol')}Cómo debe sonar</button></div>`;
    if (r.src === 'gemini') {
      $('#pres').innerHTML = `<div class="score" style="color:${col(r.score)}">${r.score}%</div>
        <div class="pitems">${r.items.map(it => `<div class="pitem ${it.ok ? 'ok' : 'bad'}"><b class="${L === 'zh' ? 'hz' : ''}">${esc(it.t || '')}</b><span>${esc(it.want || '')}</span>${it.ok ? '' : `<span class="got">oí ${esc(it.got || '?')}</span>`}</div>`).join('')}</div>
        ${r.items.filter(it => !it.ok && it.note).map(it => `<p class="small" style="margin:4px 0"><b class="${L === 'zh' ? 'hz' : ''}">${esc(it.t)}</b>: ${esc(it.note)}</p>`).join('')}
        <p class="small" style="color:var(--ink);margin-top:8px">Oí: <b class="${L === 'zh' ? 'hz' : ''}">${esc(r.heard)}</b> ${r.heardPy ? `<span class="mute">(${esc(r.heardPy)})</span>` : ''}</p>
        ${r.tips.length ? `<ul class="small tips">${r.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${mine}<p class="xs mute" style="margin-top:6px">Corrección con Gemini.</p>`;
    } else {
      const c = compare(target, r.heard, L);
      $('#pres').innerHTML = `<div class="score" style="color:${col(c.score)}">${c.score}%</div><div class="cmp ${L === 'zh' ? 'hz' : ''}" style="margin:8px 0">${c.parts.map(([ch, k]) => `<span class="${k ? 'ok' : 'bad'}" style="${L === 'en' ? 'font-size:22px' : ''}">${esc(ch)}</span>`).join(L === 'en' ? ' ' : '')}</div><p class="small" style="color:var(--ink)">Se entendió: <b class="${L === 'zh' ? 'hz' : ''}">${esc(r.heard)}</b> <span class="mute" id="phpy"></span></p><p class="small mute">${c.score >= 80 ? '¡Muy bien! Repite dos veces más para fijarlo.' : 'Lo marcado en rojo no se reconoció. Escucha en lento y repite imitando el ritmo y el tono.'}</p>${L === 'zh' ? '<p class="xs mute">Groq (Whisper) reconoce las palabras pero no juzga bien cada tono. Con una clave de Gemini te corrijo sílaba por sílaba.</p>' : ''}${mine}`;
      if (r.note) $('#pres').insertAdjacentHTML('beforeend', `<p class="xs mute">${esc(r.note)}</p>`);
      if (L === 'zh') zhPyOf(r.heard).then(p => { const el = $('#phpy'); if (el && p) el.textContent = '(' + p + ')'; });
    }
    const pm = $('#pmine'); if (pm && !myRec) pm.remove(); else if (pm) pm.onclick = () => { stopAudio(); playURL(URL.createObjectURL(myRec), 1).catch(() => {}); };
    const pg2 = $('#pgood'); if (pg2) pg2.onclick = () => speak(target, L, true);
  };
  const pronFail = e => {
    $('#pres').innerHTML = `<p class="small" style="color:var(--bad)">No pude revisar la grabación. ${esc(e.message || 'Error desconocido.')}</p>${myRec ? '<button class="btn sm" id="pretry">Revisar la misma grabación otra vez</button>' : ''}${e.busy && !S.ai.groqKey ? '<p class="xs mute" style="margin-top:6px">Consejo: agrega también una clave gratis de Groq en Ajustes. Si Gemini está ocupado, reviso con Groq.</p>' : ''}`;
    const rt = $('#pretry'); if (rt) rt.onclick = async () => { rt.disabled = true; rt.textContent = 'Revisando…'; try { const r = await pronCheck(myRec, target, !prFree && w && L === 'zh' ? w.py : '', L); logAdd('p'); showPron(r); } catch (e2) { pronFail(e2); } };
  };
  $('#pmic').onclick = async () => {
    const btn = $('#pmic');
    if (recState) { recState.stop(); return; }
    if (aiVoiceReady()) {
      stopAudio();
      let rec; try { rec = await recStart(); } catch (e) { toast('No pude usar el micrófono. Revisa el permiso del navegador.'); return; }
      btn.classList.add('on'); $('#pstate').textContent = 'Grabando… toca otra vez para terminar.';
      recState = { stop: async () => {
        recState = null; btn.classList.remove('on'); $('#pstate').textContent = 'Revisando tu pronunciación…';
        $('#pres').innerHTML = '<p class="small mute">Escuchando tu grabación…</p>';
        try {
          const { wav, secs, peak } = await toWav16k(await rec.stop()); myRec = wav;
          if (secs < 0.3 || peak < 0.02) { $('#pres').innerHTML = '<p class="small mute">No se escuchó nada. Habla más cerca del micrófono.</p>'; $('#pstate').textContent = 'Toca el micrófono para intentar otra vez.'; return; }
          const r = await pronCheck(wav, target, !prFree && w && L === 'zh' ? w.py : '', L); logAdd('p'); showPron(r);
        } catch (e) { pronFail(e); }
        $('#pstate').textContent = 'Toca el micrófono para intentar otra vez.';
      } };
      return;
    }
    const ok = micStart(L, t => { $('#pstate').textContent = 'Oí: ' + t; }, said => {
      btn.classList.remove('on');
      if (!said) { $('#pstate').textContent = 'No escuché nada. Intenta de nuevo, más cerca del micrófono.'; return; }
      logAdd('p'); showPron({ src: 'browser', heard: said });
      $('#pstate').textContent = 'Toca el micrófono para intentar otra vez.';
    });
    if (ok) { btn.classList.add('on'); $('#pstate').textContent = 'Escuchando… toca otra vez para terminar.'; }
  };
}

/* ----- Parejas ----- */
let pg = null;
/* Significado corto y limpio: sin paréntesis, sin caracteres chinos que regalen la respuesta */
const shortM = m => { let x = String(m || '').split(/[;；|]/)[0].replace(/\(.*?\)|（.*?）|\[.*?\]/g, ' ').replace(/[㐀-鿿]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,.:-]+|[\s,.:-]+$/g, '').trim(); return x.length > 40 ? x.slice(0, 38) + '…' : x; };
/* En chino las listas traen el significado en inglés: con tu IA lo paso a un español corto y lo guardo */
let esBusy = false;
async function pairsSpanish(words) {
  if (esBusy || !aiReady() || inClaude()) return false;
  S.esm = S.esm || {}; const need = words.filter(w => !S.esm[w.id]).slice(0, 40); if (!need.length) return false;
  esBusy = true;
  try {
    const t = await ai([{ role: 'user', content: 'Traduce al español el sentido principal de cada palabra china, en 1 a 4 palabras, sin paréntesis ni caracteres chinos. Responde SOLO con JSON {"0":"…","1":"…"}.\n' + need.map((w, i) => `${i}: ${w.h} = ${shortM(w.m)}`).join('\n') }], 'Eres un traductor preciso. Respondes solo con JSON válido.');
    const j = parseJSONish(t); need.forEach((w, i) => { const v = j[i] || j[String(i)]; if (v && typeof v === 'string') S.esm[w.id] = shortM(v); }); save(); return true;
  } catch (e) { return false; } finally { esBusy = false; }
}
const pairM = w => w.lang === 'zh' && S.esm && S.esm[w.id] ? S.esm[w.id] : shortM(w.m);
function newPairs() {
  const L = S.lang, pool = practicePool(L).slice();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const seenM = new Set(), seenH = new Set(), items = [];
  for (const w of pool) { const m = pairM(w); if (!m || seenM.has(m.toLowerCase()) || seenH.has(w.h) || /buscar en pleco|^variant of|^see |^old variant|^surname/i.test(m)) continue; seenM.add(m.toLowerCase()); seenH.add(w.h); items.push({ id: w.id, h: w.h, py: w.py || '', m }); if (items.length === 6) break; }
  const R = items.map((_, i) => i).sort(() => Math.random() - .5);
  pg = { lang: L, items, R, sel: null, done: new Set(), bad: new Set(), miss: 0, t0: 0, end: 0, flash: null, round: (pg && pg.lang === L ? pg.round : 0) + 1 };
  if (L === 'zh' && aiReady() && !inClaude() && pool.some(w => !(S.esm && S.esm[w.id]))) pairsSpanish(pool).then(ok => { if (ok && pg && !pg.t0 && view === 'practicar' && prTab === 'parejas') { const r = pg.round; pg = null; newPairs(); pg.round = r; pParejas(); } });
}
function pParejas() {
  if (!pg || pg.lang !== S.lang) newPairs();
  const L = S.lang, el = $('#pbody'), best = S.best[L];
  if (pg.items.length < 3) { el.innerHTML = needStudy('Parejas (necesita al menos 3)'); return; }
  const fin = pg.done.size === pg.items.length, n = pg.items.length;
  const head = `<div class="row" style="flex-wrap:wrap;gap:8px;margin-bottom:10px"><p class="mute sp" style="margin:0">Toca una palabra y luego su significado. ${best ? 'Tu mejor tiempo: <b>' + best.toFixed(1) + ' s</b>.' : ''}</p><span class="tag">Ronda ${pg.round}</span><span class="tag ${pg.miss ? 'red' : ''}">${pg.miss} ${pg.miss === 1 ? 'error' : 'errores'}</span></div><div class="meter jade" style="margin-bottom:12px"><i style="width:${100 * pg.done.size / n}%"></i></div>`;
  if (fin) {
    const secs = (pg.end - pg.t0) / 1000;
    el.innerHTML = head + `<div class="card" style="text-align:center"><div class="hz" style="font-size:40px">${pg.miss ? '好' : '赞'}</div><h2 style="margin:8px 0 4px">${secs.toFixed(1)} segundos</h2><p class="mute" style="margin:0 0 12px">${pg.miss ? pg.miss + (pg.miss === 1 ? ' error' : ' errores') : 'Sin errores'}${best && secs <= best ? ' · ¡nuevo récord!' : ''}</p>
      <div style="text-align:left;max-width:520px;margin:0 auto">${pg.items.map((it, i) => `<div class="row" style="padding:8px 0;border-top:1px solid var(--line)"><button class="icon" data-say="${i}" aria-label="Escuchar">${ic('vol')}</button><div class="sp">${L === 'zh' ? `<span class="hz" style="font-size:22px;font-weight:700">${esc(it.h)}</span> ${pyHTML(it.py)}` : `<b>${esc(it.h)}</b>`}<div class="small mute">${esc(it.m)}</div></div>${pg.bad.has(i) ? '<span class="tag red">Fallaste</span>' : ''}</div>`).join('')}</div>
      <div class="row" style="justify-content:center;margin-top:14px"><button class="btn pri" id="pgN">Otra ronda</button></div></div>`;
    $('#pgN').onclick = () => { newPairs(); pParejas(); };
    $$('[data-say]', el).forEach(b => b.onclick = () => speak(pg.items[+b.dataset.say].h, L));
    return;
  }
  const cls = (s, i) => { const f = pg.flash; let c = 'pair'; if (pg.done.has(i)) c += ' gone'; if (pg.sel && pg.sel.s === s && pg.sel.i === i) c += ' sel'; if (f && f.ok && f.i === i) c += ' ok'; if (f && !f.ok && ((s === 'l' && f.l === i) || (s === 'r' && f.r === i))) c += ' bad shake'; return c; };
  const lb = i => `<button class="${cls('l', i)} ${L === 'zh' ? 'hz' : ''}" data-s="l" data-i="${i}" style="${L === 'zh' ? 'font-size:26px' : 'font-weight:800'}">${esc(pg.items[i].h)}${pg.done.has(i) && L === 'zh' ? `<small style="display:block;font-size:13px;font-family:inherit;font-weight:500">${esc(pg.items[i].py)}</small>` : ''}</button>`;
  const rb = i => `<button class="${cls('r', i)}" data-s="r" data-i="${i}">${esc(pg.items[i].m)}</button>`;
  /* Una sola cuadrícula: cada fila tiene una palabra y un significado, todas del mismo alto */
  el.innerHTML = head + `<div class="pairhead"><div class="eyebrow">${L === 'zh' ? 'Palabra' : 'Word'}</div><div class="eyebrow">Significado</div></div><div class="pairs">${pg.items.map((_, k) => lb(k) + rb(pg.R[k])).join('')}</div>
    ${L === 'zh' && !(aiReady() && !inClaude()) && pg.items.some(it => !(S.esm && S.esm[it.id])) ? '<p class="xs mute" style="margin-top:10px">Los significados salen en inglés. Con tu IA conectada en Ajustes salen en español.</p>' : ''}`;
  $$('.pair', el).forEach(b => b.onclick = () => {
    if (pg.flash) return;
    if (!pg.t0) pg.t0 = Date.now();
    const s = b.dataset.s, i = +b.dataset.i;
    if (s === 'l') speak(pg.items[i].h, L);
    if (pg.sel && pg.sel.s === s && pg.sel.i === i) { pg.sel = null; return pParejas(); }
    if (!pg.sel || pg.sel.s === s) { pg.sel = { s, i }; return pParejas(); }
    const a = pg.sel; pg.sel = null;
    const l = s === 'l' ? i : a.i, r = s === 'r' ? i : a.i;
    if (l === r) {
      pg.flash = { ok: true, i: l }; pParejas();
      setTimeout(() => {
        pg.flash = null; pg.done.add(l);
        if (pg.done.size === pg.items.length) { pg.end = Date.now(); const secs = (pg.end - pg.t0) / 1000; const old = S.best[L]; if (!old || secs < old) S.best[L] = secs; logAdd('g'); if (!pg.miss) confetti(); }
        pParejas();
      }, 280);
    } else {
      pg.miss++; pg.bad.add(l); pg.flash = { ok: false, l, r }; pParejas();
      setTimeout(() => { pg.flash = null; pParejas(); }, 520);
    }
  });
}

/* ===== TUTOR IA ===== */
let chat = [];
try { chat = JSON.parse(localStorage.getItem(KEY + '-chat')) || []; } catch (e) {}
function aiNotice() {
  if (inClaude()) return `<div class="notice">${ic('info', 'color:var(--warn)')}<div><b>Dentro de Claude la IA externa está bloqueada.</b> Todo lo demás funciona aquí. Para usar el tutor abre la versión de tu computadora (carpeta ritmo-app, con <span class="kbd">npx serve .</span>) con tu clave gratis de Groq o Gemini, o con Ollama.</div></div>`;
  if (!aiReady()) return `<div class="notice">${ic('info', 'color:var(--warn)')}<div><b>Conecta una IA gratis para usar el tutor.</b> Groq o Gemini con tu propia clave gratuita, u Ollama en tu computadora. <button class="btn sm" data-act="settings" style="margin-top:8px">Configurar IA</button></div></div>`;
  return '';
}
function rTutor() {
  const L = S.lang, dw = dayWords(L), words = dw.map(w => w.h).join(L === 'zh' ? '、' : ', ');
  const presets = L === 'zh' ? [
    ['Historia con las de hoy', `Escribe una historia corta (6 a 8 oraciones, nivel ${levelName('zh', S.tracks.zh.level)}) que use estas palabras: ${words}. Debajo de cada oración pon pinyin y traducción al español. Al final hazme 3 preguntas de comprensión en chino.`],
    ['Conversación conmigo', `Vamos a conversar en chino a mi nivel sobre un tema cotidiano. Usa algunas de estas palabras: ${words}. Haz una sola pregunta a la vez, con pinyin y traducción, y corrige mis respuestas con amabilidad.`],
    ['Quiz de 5 preguntas', `Hazme un quiz de 5 preguntas (una a la vez, espera mi respuesta) sobre estas palabras: ${words}. Mezcla: significado, pinyin y tono, completar la oración.`],
    ['Palabras que confundo', `De estas palabras: ${words}, ¿cuáles se suelen confundir con otras parecidas (sonido, forma o significado)? Explica la diferencia con ejemplos.`],
    ['Gramática del nivel', `Explícame un punto de gramática importante para ${S.exam.zh}, con 3 ejemplos y un mini ejercicio.`]
  ] : [
    ['Story with today\'s words', `Write a short story (8 sentences, ${levelName('en', S.tracks.en.level)}) using: ${words}. Bold each target word. Then ask me 3 comprehension questions.`],
    ['Talk with me', `Let's have a conversation in English at my level. Ask one question at a time, use some of these: ${words}, and correct my mistakes kindly (explain in Spanish briefly).`],
    ['Quiz (5 questions)', `Quiz me with 5 questions, one at a time, waiting for my answer, on: ${words}. Mix definitions, fill-in-the-gap and collocations.`],
    ['Phrasal verbs & nuance', `From these: ${words}, explain the nuance and common collocations, with one example each.`],
    ['Writing feedback', `I will write a paragraph. Score it for ${S.exam.en} (use its official scale), list errors, and give an improved version. Ask me for the paragraph now.`]
  ];
  $('#v-tutor').innerHTML = `<div class="head"><div class="sp"><div class="eyebrow">IA gratis, sin plan de pago</div><h1>Tutor IA</h1></div><span class="tag ${aiReady() ? 'jade' : ''}">${aiReady() ? esc({ groq: 'Groq', gemini: 'Gemini', ollama: 'Ollama local' }[S.ai.provider]) : 'Sin configurar'}</span><button class="btn sm" data-act="settings">${ic('gear')}Configurar</button></div>
  ${aiNotice()}
  <div class="chips">${presets.map((p, i) => `<button class="btn sm" data-p="${i}" style="flex:none">${esc(p[0])}</button>`).join('')}<button class="btn sm ghost" id="tclr" style="flex:none">Borrar chat</button></div>
  <div class="card"><div class="chat" id="tchat"></div>
  <div class="composer"><textarea id="tin" placeholder="Escribe tu mensaje…"></textarea><button class="icon" id="tmic" aria-label="Dictar">${ic('mic')}</button><button class="btn pri" id="tsend">Enviar</button></div></div>`;
  const box = $('#tchat');
  const draw = () => { box.innerHTML = chat.map(m => `<div class="msg ${m.role === 'user' ? 'u' : 'a'}">${m.role === 'user' ? esc(m.content) : fmt(m.content) + `<div class="row" style="margin-top:6px"><button class="btn sm ghost" data-say="${esc(m.content.slice(0, 600))}" aria-label="Escuchar">${ic('vol')}</button></div>`}</div>`).join('') || `<p class="mute">Elige una práctica arriba o escribe lo que quieras: “corrige este texto”, “¿cuál es la diferencia entre 以为 y 认为?”, “simula una entrevista del examen”.</p>`; box.scrollTop = box.scrollHeight; };
  draw();
  box.onclick = e => { const b = e.target.closest('[data-say]'); if (b) { const t = b.dataset.say; const zhOnly = (t.match(/[一-鿿，。？！、]+/g) || []).join('。'); speak(L === 'zh' && zhOnly ? zhOnly : t, L === 'zh' ? 'zh' : 'en'); } };
  const send = async (text) => {
    text = (text || '').trim(); if (!text) return; chat.push({ role: 'user', content: text }); draw(); $('#tin').value = '';
    const ph = document.createElement('div'); ph.className = 'msg a'; ph.style.width = '60%'; ph.innerHTML = SHIM; box.appendChild(ph); box.scrollTop = box.scrollHeight;
    try { const t = await ai(chat.slice(-16)); chat.push({ role: 'assistant', content: t }); logAdd('a'); }
    catch (e) { chat.push({ role: 'assistant', content: '⚠ ' + e.message }); }
    try { localStorage.setItem(KEY + '-chat', JSON.stringify(chat.slice(-40))); } catch (e) {}
    if (view === 'tutor') draw();
  };
  rTutor.send = send;
  $$('#v-tutor [data-p]').forEach(b => b.onclick = () => send(presets[+b.dataset.p][1]));
  $('#tsend').onclick = () => send($('#tin').value);
  $('#tin').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send($('#tin').value); } };
  $('#tclr').onclick = () => { chat = []; try { localStorage.removeItem(KEY + '-chat'); } catch (e) {} rTutor(); };
  $('#tmic').onclick = () => { if (recState) return recState.stop(); const b = $('#tmic'); if (micStart(L, t => $('#tin').value = t, () => b.style.color = '')) b.style.color = 'var(--red)'; };
}

/* ===== EXÁMENES ===== */
const zhW = () => dayWords('zh').map(w => w.h).join('、'), enW = () => dayWords('en').map(w => w.h).join(', '), zhLv = () => levelName('zh', S.tracks.zh.level);
const EXAMS = {
  hsk: { lang: 'zh', name: 'HSK 3.0', full: 'HSK 3.0 (niveles 1 a 9)',
    facts: [['9 niveles', 'Básico 1-3, intermedio 4-6, avanzado 7-9.'], ['Vocabulario', 'Acumulado: 300 (1), 500 (2), 1.000 (3), 2.000 (4), 3.600 (5), 5.400 (6).'], ['Examen oral', 'Desde el nivel 3 se inscribe junto con el examen oral del mismo nivel (así fue en las pruebas piloto).'], ['Duración escrita', 'HSK 4: 70 preguntas, unos 85 min, más 20 min de oral. HSK 5: 72 preguntas, 110 min. HSK 6: 82 preguntas, 125 min.'], ['Fechas', 'Pilotos el 31 ene y 20 sep de 2026. Lanzamiento mundial de niveles 1-6 anunciado para el 13 dic 2026. Confirma en chinesetest.cn.']],
    sources: [['Sitio oficial de inscripción: chinesetest.cn', 'https://www.chinesetest.cn'], ['Gobierno de Pekín: inscripción HSK 3.0 (dic 2025)', 'https://english.beijing.gov.cn/studyinginbeijing/news/202512/t20251222_4355931.html'], ['Resumen de cambios (fuente secundaria, actualizado 1 nov 2026)', 'https://studycli.org/hsk/the-new-hsk/']],
    tasks: [
      ['Ordenar palabras', 'Escritura', () => `Crea 3 ejercicios de ordenar palabras al estilo HSK nivel ${zhLv()} usando palabras como: ${zhW()}. Muestra solo las piezas desordenadas numeradas, sin la respuesta. Espera mis respuestas y luego corrige.`],
      ['Completar con la palabra', 'Lectura · 选词填空', () => `Crea 5 oraciones estilo HSK nivel ${zhLv()} con un hueco, y una lista de 6 opciones (5 correctas y 1 distractora) tomadas de: ${zhW()}. No des la respuesta; espera la mía.`],
      ['Escuchar y repetir', 'Oral', 'repeat'],
      ['Responder una pregunta', 'Oral · 1 minuto', () => `Hazme una pregunta de la parte oral del HSK nivel ${zhLv()} (tema cotidiano). Escríbela en chino con pinyin. Cuando yo responda, evalúa vocabulario, gramática y fluidez, da una nota aproximada del 1 al 10 y una respuesta modelo.`],
      ['Escribir un párrafo', 'Escritura', () => `Dame una consigna de escritura del HSK nivel ${zhLv()} (80 a 120 caracteres) que use 3 de estas palabras: ${zhW()}. Cuando la entregue, corrígela con una versión mejorada.`]
    ] },
  toefl: { lang: 'en', name: 'TOEFL iBT', full: 'TOEFL iBT (formato desde el 21 de enero de 2026)',
    facts: [['Escala 1 a 6', 'Cada sección y la nota total van de 1 a 6 en medios puntos, alineado con el MCER. Por dos años también se reporta el equivalente 0-120.'], ['Reading · 30 min', 'Complete the Words, Read in Daily Life, Read an Academic Passage. Adaptativo.'], ['Listening · 29 min', 'Listen and Choose a Response, Conversation, Announcement, Academic Talk. Adaptativo.'], ['Writing · 23 min', 'Build a Sentence, Write an Email, Write for an Academic Discussion.'], ['Speaking · 8 min', 'Listen and Repeat, Take an Interview. Calcula unas 2 horas en total.']],
    sources: [['ETS: contenido y estructura del TOEFL iBT', 'https://www.in.ets.org/toefl/institutions/ibt/about/content-structure.html'], ['ETS: cambios de enero de 2026', 'https://toeflaccess.ets.org/help/en/articles/11758550-toefl-ibt-updates-coming-january-2026']],
    tasks: [
      ['Build a Sentence', 'Writing', () => `Create 5 TOEFL iBT 2026 "Build a Sentence" items: each shows a short prompt from one speaker and a scrambled response as numbered word chunks. Use vocabulary like: ${enW()}. Don't show answers; wait for mine, then correct.`],
      ['Write an Email', 'Writing', () => `Give me a TOEFL iBT 2026 "Write an Email" task (situation + 3 things to include, about 7 minutes). When I submit, score it 1-6 with the official-style criteria, list errors and show an improved version.`],
      ['Academic Discussion', 'Writing', () => `Give me a TOEFL iBT "Write for an Academic Discussion" task: professor question + two student posts. When I submit (aim 100+ words), score 1-6, explain why and give a model answer.`],
      ['Listen and Repeat', 'Speaking', 'repeat'],
      ['Take an Interview', 'Speaking', () => `Act as the TOEFL iBT 2026 "Take an Interview" task. Ask me 4 questions one at a time about a single topic, waiting for each answer. At the end score my speaking 1-6 (fluency, grammar, vocabulary, coherence) and give tips in Spanish.`],
      ['Complete the Words', 'Reading', () => `Create a TOEFL iBT 2026 "Complete the Words" passage (~70 words, academic) where the second half of some words is missing (show them like "acad___"). Number the gaps; wait for my answers, then correct.`]
    ] },
  ielts: { lang: 'en', name: 'IELTS Academic', full: 'IELTS Academic',
    facts: [['Bandas 1 a 9', 'Cada sección y la nota total se dan en bandas enteras o medias (por ejemplo 6.5). Total del examen: 2 h 45 min.'], ['Listening · ~30 min', '4 partes y 40 preguntas. Cada grabación se oye una sola vez, con acentos británico, australiano, neozelandés y norteamericano.'], ['Reading · 60 min', '3 textos (2.150 a 2.750 palabras en total) y 40 preguntas de 11 tipos, como True/False/Not given y encabezados.'], ['Writing · 60 min', 'Tarea 1: describir un gráfico, tabla o diagrama (mín. 150 palabras, ~20 min). Tarea 2: ensayo (mín. 250 palabras, ~40 min); vale el doble.'], ['Speaking · 11 a 14 min', 'Entrevista cara a cara con un examinador, en 3 partes: preguntas personales, turno largo y discusión. Se puede rendir en centro o en línea.']],
    sources: [['IELTS: formato del IELTS Academic', 'https://ielts.org/take-a-test/test-types/ielts-academic-test'], ['IELTS: Reading', 'https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-reading'], ['IELTS: Writing', 'https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-writing']],
    tasks: [
      ['Writing Task 1', 'Writing · 150 palabras', () => `Give me an IELTS Academic Writing Task 1: describe a chart or table (present the data clearly as a short list of numbers, no images). When I submit (150+ words), give band scores 1-9 for Task Achievement, Coherence and Cohesion, Lexical Resource and Grammatical Range and Accuracy, list errors and show a band 8 model.`],
      ['Writing Task 2', 'Writing · 250 palabras', () => `Give me an IELTS Academic Writing Task 2 essay question. When I submit (250+ words), score it 1-9 on the four official criteria, explain briefly in Spanish, and show an improved version using some of: ${enW()}.`],
      ['Speaking Part 2', 'Speaking · tarjeta', () => `Act as an IELTS examiner for Speaking Part 2. Give me a cue card (topic + 3-4 bullet points), tell me I have 1 minute to prepare and should speak 1-2 minutes. When I answer, ask 2 follow-up Part 3 questions one at a time, then give band estimates 1-9 (fluency, vocabulary, grammar, pronunciation as far as text allows) and tips in Spanish.`],
      ['Speaking Part 1', 'Speaking · entrevista', () => `Act as an IELTS examiner for Speaking Part 1. Ask me 5 short personal questions one at a time, waiting for each answer. Then give feedback and better phrasings, using some of: ${enW()}.`],
      ['True / False / Not given', 'Reading', () => `Write a 200-word academic passage and 6 IELTS "True / False / Not Given" statements about it. Wait for my answers, then correct and explain each one in Spanish.`],
      ['Sombra (shadowing)', 'Listening y pronunciación', 'repeat']
    ] }
};
let exTab = null, repeatSet = null, repeatI = 0;
function rExamen() {
  const L = S.lang, keys = L === 'zh' ? ['hsk'] : ['toefl', 'ielts'];
  if (!keys.includes(exTab)) exTab = L === 'zh' ? 'hsk' : /IELTS/i.test(S.exam.en) ? 'ielts' : 'toefl';
  const E = EXAMS[exTab];
  $('#v-examen').innerHTML = `<div class="head"><div class="sp"><div class="eyebrow">Meta: ${esc(S.exam[L])}</div><h1>Exámenes</h1></div></div>
  ${keys.length > 1 ? `<div class="subtabs" id="extabs">${keys.map(k => `<button data-k="${k}" aria-pressed="${k === exTab}">${esc(EXAMS[k].name)}</button>`).join('')}</div>` : ''}
  <div class="card"><div class="row"><h2 class="sp" style="margin:0">${esc(E.full)}</h2><span class="tag">Revisado el 15 dic 2026</span></div>
  <div class="facts" style="margin-top:12px">${E.facts.map(f => `<div class="fact"><b>${esc(f[0])}</b><span class="small mute">${esc(f[1])}</span></div>`).join('')}</div>
  <p class="src" style="margin-top:12px">Fuentes: ${E.sources.map(s => `<a href="${esc(s[1])}" target="_blank" rel="noopener">${esc(s[0])}</a>`).join(' · ')}. Confirma fechas y precios en el sitio oficial antes de inscribirte.</p></div>
  <h2 style="margin-top:24px">Practica como en el examen</h2>
  ${aiNotice()}
  <div class="grid3">${E.tasks.map((t, i) => `<div class="card task"><span class="tag red">${esc(t[1])}</span><h3 style="margin:4px 0 8px">${esc(t[0])}</h3><button class="btn pri sm" data-t="${i}">Empezar</button></div>`).join('')}</div>
  <div id="exrep"></div>`;
  const et = $('#extabs'); if (et) et.onclick = e => { const b = e.target.closest('button'); if (b) { exTab = b.dataset.k; rExamen(); } };
  $$('#v-examen [data-t]').forEach(b => b.onclick = async () => {
    const t = E.tasks[+b.dataset.t]; logAdd('x');
    if (t[2] === 'repeat') return startRepeat(L, exTab);
    go('tutor'); rTutor.send(t[2]());
  });
}
async function startRepeat(L, ex) {
  const out = $('#exrep'); out.innerHTML = `<div class="card" style="margin-top:16px">${SHIM}</div>`;
  let lines = [];
  try {
    const t = await ai([{ role: 'user', content: L === 'zh' ? `Escribe 7 oraciones en chino para un ejercicio de "escuchar y repetir" del HSK nivel ${zhLv()}, de más corta a más larga, usando palabras como ${zhW()}. Una oración por línea, solo caracteres chinos, sin numeración, sin pinyin.` : ex === 'ielts' ? `Write 7 natural sentences an IELTS Listening speaker might say (campus tour, lecture intro, booking a course), from short to long. One per line, no numbering.` : `Write 7 sentences for the TOEFL iBT "Listen and Repeat" task (a guide at a campus or museum talking), from short to long. One per line, no numbering.` }]);
    lines = t.split('\n').map(s => s.replace(/^[\d.)\-*\s]+/, '').replace(/\*/g, '').trim()).filter(s => s && (L === 'zh' ? /[一-鿿]/.test(s) : /[a-z]/i.test(s))).slice(0, 7);
  } catch (e) { out.innerHTML = `<div class="card" style="margin-top:16px">⚠ ${esc(e.message)}</div>`; return; }
  repeatSet = lines; repeatI = 0; drawRepeat(L);
}
function drawRepeat(L) {
  const out = $('#exrep'); const s = repeatSet[repeatI]; if (!s) { out.innerHTML = '<div class="card" style="margin-top:16px"><h3>¡Terminaste las 7 frases!</h3></div>'; return; }
  out.innerHTML = `<div class="card" style="margin-top:16px"><div class="row"><h3 class="sp">Escuchar y repetir · ${repeatI + 1} de ${repeatSet.length}</h3><label class="small" style="margin:0"><input type="checkbox" id="rhide" checked> Ocultar texto</label></div>
  <p id="rtext" class="${L === 'zh' ? 'hz' : ''}" style="font-size:24px;filter:blur(8px)">${esc(s)}</p>
  <div class="row"><button class="btn" id="rplay">${ic('vol')}Escuchar</button><button class="mic" id="rmic" style="width:60px;height:60px" aria-label="Repetir">${ic('mic')}</button><button class="btn ghost" id="rnext">Siguiente ${ic('right')}</button></div><div id="rres" class="small" style="margin-top:10px"></div></div>`;
  $('#rhide').onchange = e => $('#rtext').style.filter = e.target.checked ? 'blur(8px)' : 'none';
  $('#rplay').onclick = () => speak(s, L); speak(s, L);
  $('#rnext').onclick = () => { repeatI++; drawRepeat(L); };
  $('#rmic').onclick = () => { if (recState) return recState.stop(); const b = $('#rmic'); if (micStart(L, t => $('#rres').textContent = 'Oí: ' + t, said => { b.classList.remove('on'); const r = compare(s, said, L); logAdd('p'); $('#rres').innerHTML = `<b style="font-size:22px;color:${r.score >= 80 ? 'var(--jade)' : 'var(--red)'}">${r.score}%</b> · se entendió: ${esc(said)}`; $('#rtext').style.filter = 'none'; })) b.classList.add('on'); };
}

/* ===== PROGRESO ===== */
function leechCard(L) {
  const ids = Object.keys(S.srs).filter(k => k.startsWith(L + '|') && isLeech(k)).sort((a, b) => S.srs[b].l - S.srs[a].l);
  if (!ids.length) return '';
  const ws = ids.map(id => [id, wordById(id)]).filter(x => x[1]).slice(0, 15);
  return `<div class="card" style="margin-top:16px"><div class="row"><h3 class="sp" style="margin:0">Se te resisten (${ids.length})</h3><button class="btn sm" id="leechNow">${ic('repeat')}Repasarlas ahora</button></div><p class="small mute">Las que has fallado ${LEECH} veces o más. Al salir en Repasar puedes pedir un truco nuevo con IA.</p><div class="words" style="margin-top:8px">${ws.map(([id, x]) => `<div class="w"><div class="${L === 'zh' ? 'hz' : 'en'}" style="font-weight:700">${esc(x.h)}</div><div class="m">${esc(x.m)}</div><div class="xs mute">${S.srs[id].l} fallos</div></div>`).join('')}</div></div>`;
}
function rProgreso() {
  const L = S.lang, keys = Object.keys(S.srs), mine = keys.filter(k => k.startsWith(L + '|'));
  const mature = mine.filter(k => S.srs[k].i >= 21).length, young = mine.length - mature;
  let r30 = 0, ok30 = 0; for (let i = 0; i < 30; i++) { const d = new Date(); d.setDate(d.getDate() - i); const l = S.log[dkey(d)]; if (l) { r30 += l.r || 0; ok30 += l.ok || 0; } }
  const weeks = 20, start = new Date(); start.setDate(start.getDate() - start.getDay() - (weeks - 1) * 7);
  const cells = []; for (let i = 0; i < weeks * 7; i++) { const d = new Date(start); d.setDate(start.getDate() + i); const n = d > new Date() ? -1 : act(dkey(d)); cells.push([dkey(d), n]); }
  const lvl = n => n <= 0 ? '' : n < 5 ? 'l1' : n < 15 ? 'l2' : n < 35 ? 'l3' : 'l4';
  const fc = Array.from({ length: 7 }, (_, i) => { const end = startOfToday() + (i + 1) * DAY; const st = i === 0 ? 0 : startOfToday() + i * DAY; return mine.filter(k => S.srs[k].d < end && S.srs[k].d >= st).length; });
  const fmax = Math.max(1, ...fc);
  const days = Object.keys(S.log).filter(k => act(k) > 0).length;
  $('#v-progreso').innerHTML = `<div class="head"><div class="sp"><div class="eyebrow">${L === 'zh' ? 'Chino' : 'Inglés'}</div><h1>Progreso</h1></div></div>
  <div class="kpis">
    <div class="kpi"><b>${streak()}</b><span>${streak() === 1 ? 'día seguido' : 'días seguidos'} · mejor racha ${bestStreak()}</span></div>
    <div class="kpi"><b>${mine.length}</b><span>palabras en tu mazo</span></div>
    <div class="kpi"><b>${mature}</b><span>bien fijadas (repaso a 21+ días)</span></div>
    <div class="kpi"><b>${r30 ? Math.round(100 * ok30 / r30) + '%' : '—'}</b><span>aciertos en 30 días</span></div>
  </div>
  <div class="card" style="margin-top:16px"><div class="row"><h2 class="sp" style="margin:0">Actividad</h2><span class="small mute">${days} días estudiados</span></div>
    <div class="heat" style="margin-top:12px">${cells.map(([k, n]) => `<i class="${lvl(n)}" title="${k}: ${Math.max(0, n)}" style="${n < 0 ? 'visibility:hidden' : ''}"></i>`).join('')}</div>
    <div class="row xs mute" style="margin-top:6px">Menos <i style="width:12px;height:12px;border-radius:3px;background:var(--bg2);display:inline-block"></i><i style="width:12px;height:12px;border-radius:3px;background:var(--red);display:inline-block"></i> Más</div>
  </div>
  <div class="grid2" style="margin-top:16px">
    <div class="card"><h2>Repasos de los próximos 7 días</h2>
      <div class="bars">${fc.map((n, i) => { const d = new Date(); d.setDate(d.getDate() + i); return `<div><b>${n}</b><i style="height:${Math.round(100 * n / fmax)}%"></i>${i === 0 ? 'hoy' : d.toLocaleDateString('es', { weekday: 'short' }).slice(0, 3)}</div>`; }).join('')}</div>
      <p class="small mute" style="margin-top:10px">${young} palabras aún en aprendizaje. Hacer los repasos cada día evita que se acumulen.</p>
    </div>
    <div class="card"><h2>Avance en tus listas</h2>
      ${['zh', 'en'].map(l => { const t = S.tracks[l], len = list(l, t.level).length, inDeck = keys.filter(k => k.startsWith(l + '|' + t.level + '|')).length; return `<div class="track"><div class="row"><b class="sp">${l === 'zh' ? '中文' : 'English'} · ${esc(levelName(l, t.level))}</b><span class="small mute">${inDeck} / ${len}</span></div><div class="meter jade" style="margin:6px 0"><i style="width:${len ? (100 * inDeck / len).toFixed(1) : 0}%"></i></div><div class="small mute">Día ${t.day} de ${maxDay(l)}${len && inDeck < len ? ` · a este ritmo terminas en unos ${Math.ceil((len - inDeck) / t.per)} días` : ''}</div></div>`; }).join('')}
      ${L === 'zh' ? `<h3 style="margin-top:14px">Tonos</h3>${[1, 2, 3, 4].map(t => { const a = S.tones[t] || [0, 0]; const p = a[1] ? Math.round(100 * a[0] / a[1]) : null; return `<div class="hbar"><span class="t${t}" style="font-weight:800">Tono ${t}</span><div class="meter"><i style="width:${p || 0}%;background:var(--t${t})"></i></div><span class="small mute">${p === null ? '—' : p + '%'}</span></div>`; }).join('')}` : ''}
      ${S.best[L] ? `<p class="small" style="margin-top:10px">Mejor tiempo en Parejas: <b>${S.best[L].toFixed(1)} s</b></p>` : ''}
    </div>
  </div>`;
}

/* ===== BUSCAR ===== */
let searchIdx = null;
function buildIndex() {
  const out = [];
  for (const lang of ['zh', 'en']) for (const [lv] of LEVELS[lang]) list(lang, lv).forEach((r, i) => { if (!r || !r[0]) return; const w = mk(lang, lv, i, r); out.push({ w, pb: lang === 'zh' ? w.py.split(/\s+/).map(s => sylInfo(s).base.replace(/[^a-zv]/g, '')).join('') : '', m: (w.m || '').toLowerCase(), h: w.h.toLowerCase() }); });
  return out;
}
function openSearch() {
  if (!searchIdx) searchIdx = buildIndex();
  $('#dlgin').innerHTML = `<div class="row"><h2 class="sp" style="margin:0">Buscar palabra</h2><button class="icon" id="sxx" aria-label="Cerrar">${ic('x')}</button></div>
  <input type="search" id="sq" placeholder="汉字, pinyin sin tonos (xuexi), word o significado" style="margin-top:12px" autocomplete="off">
  <div id="sres" style="margin-top:8px"><p class="small mute">Busca en todas tus listas de chino e inglés.</p></div>`;
  $('#sxx').onclick = () => $('#dlg').close();
  const run = () => {
    const raw = $('#sq').value.trim(), q = raw.toLowerCase(); if (!q) { $('#sres').innerHTML = '<p class="small mute">Busca en todas tus listas de chino e inglés.</p>'; return; }
    const qp = q.replace(/[\s']/g, '').replace(/ü/g, 'v').replace(/\d/g, '');
    const res = []; for (const x of searchIdx) { let sc = 0; if (x.h === q) sc = 3; else if (x.h.includes(q)) sc = 2; else if (qp.length >= 2 && /^[a-zv]+$/.test(qp) && x.pb && x.pb.startsWith(qp)) sc = 2; else if (q.length >= 2 && x.m.includes(q)) sc = 1; if (sc) res.push([sc, x.w]); if (res.length > 400) break; }
    res.sort((a, b) => b[0] - a[0] || a[1].h.length - b[1].h.length);
    $('#sres').innerHTML = res.slice(0, 40).map(([, w]) => `<div class="res">${w.lang === 'zh' && rubyHTML(w.h, w.py) ? `<div class="hz">${rubyHTML(w.h, w.py)}</div><div class="info">` : `<div class="${w.lang === 'zh' ? 'hz' : ''}" style="${w.lang === 'en' ? 'font-weight:800;font-size:17px' : ''}">${esc(w.h)}</div><div class="info">${w.lang === 'zh' ? `<div>${pyHTML(w.py)}</div>` : ''}`}<div class="small mute">${esc(w.m)}</div><span class="tag" style="margin-top:4px">${esc(levelName(w.lang, w.level))}</span></div><button class="icon" data-say="${esc(w.id)}" aria-label="Escuchar">${ic('vol')}</button>${card(w.id) ? `<span class="tag jade">${ic('check', 'width:14px;height:14px')}</span>` : `<button class="btn sm" data-add="${esc(w.id)}">${ic('plus')}Repaso</button>`}</div>`).join('') || '<p class="small mute">Sin resultados.</p>';
  };
  $('#sq').oninput = run;
  $('#sres').onclick = e => { const s = e.target.closest('[data-say]'); if (s) { const w = wordById(s.dataset.say); if (w) speak(w.h, w.lang); } const a = e.target.closest('[data-add]'); if (a) { addCard(a.dataset.add); toast('Agregada a tu repaso.'); run(); renderNav(); } };
  $('#dlg').showModal(); setTimeout(() => $('#sq') && $('#sq').focus(), 30);
}

/* ===== Atajos ===== */
document.addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
  if ($('#dlg').open) return;
  if (e.key === '/') { e.preventDefault(); openSearch(); return; }
  if (view === 'repasar' && rv) {
    if ((e.key === 'z' || e.key === 'Z') && $('#qundo')) { $('#qundo').click(); return; }
    if (!rv.cur) return;
    if (e.key === ' ' && $('#qshow')) { e.preventDefault(); $('#qshow').click(); }
    if (/^[1-4]$/.test(e.key) && rv.cur.shown) { const b = $(`.grades button[data-g="${e.key}"]`); if (b) b.click(); }
  }
  if (view === 'practicar' && prTab === 'tonos' && /^[1-5]$/.test(e.key)) pickTone(+e.key);
});

/* ===== Diccionario de chino completo (CC-CEDICT, por partes) ===== */
const CED_N = 32;
function cedFile(c) { return 'dict-zh-' + String(c.codePointAt(0) % CED_N).padStart(2, '0') + '.js'; }
async function loadDict(chars) {
  window.CED = window.CED || {};
  const files = [...new Set([...chars].filter(isHan).map(cedFile))];
  await Promise.all(files.map(f => loadScript(f).catch(() => {})));
}
let zhIdx = null, enIdx = null;
function bundledZh() {
  if (zhIdx) return zhIdx; zhIdx = new Map();
  for (const lv of ['1-3', '4', '5', '6']) list('zh', lv).forEach((r, i) => { if (r[0] && !zhIdx.has(r[0])) zhIdx.set(r[0], { lv, i, py: r[1] || '', m: /buscar en pleco/i.test(r[2] || '') ? '' : (S.mean[idOf('zh', lv, i)] || r[2] || '') }); });
  return zhIdx;
}
const enKey = s => String(s || '').toLowerCase().replace(/[’]/g, "'").replace(/^(to|a|an|the)\s+/, '').replace(/[^a-z' -]/g, '').trim();
function bundledEn() {
  if (enIdx) return enIdx; enIdx = new Map();
  for (const lv of ['NAWL', 'B2', 'C1']) list('en', lv).forEach((r, i) => { const k = enKey(r[0]); if (k && !enIdx.has(k)) enIdx.set(k, { lv, i, m: S.mean[idOf('en', lv, i)] || r[1] || '' }); });
  return enIdx;
}
function cedGet(h) { return (window.CED && CED[h]) || null; }
function lookupZh(h) {
  const b = bundledZh().get(h), c = cedGet(h);
  const readings = c ? c.map(([py, m]) => ({ py, m })) : [];
  if (b) return { py: b.py, m: b.m || (readings[0] && readings[0].m) || '', from: 'HSK ' + b.lv, readings };
  if (readings.length) return { py: readings[0].py, m: readings[0].m, from: 'diccionario', readings };
  const chars = [...h].filter(isHan);
  const py = chars.map(ch => { const x = cedGet(ch); return x ? x[0][0] : '?'; }).join(' ');
  const hint = chars.map(ch => { const x = cedGet(ch); return x ? ch + ' ' + x[0][1].split(';')[0] : ''; }).filter(Boolean).join(' · ');
  return { py, m: '', from: '', readings: [], hint };
}
function lookupEn(h) { const b = bundledEn().get(enKey(h)); return b ? { m: b.m, from: 'lista ' + b.lv } : { m: '', from: '' }; }

/* pinyin con números → con tildes (ban4 → bàn) */
function numToMarks(s) {
  const T = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', 'ü': 'ǖǘǚǜ' };
  return String(s || '').replace(/u:|v/g, 'ü').replace(/([a-zü]+)([1-5])/gi, (all, syl, t) => {
    t = +t; if (t === 5) return syl; const low = syl.toLowerCase();
    let i = low.indexOf('a'); if (i < 0) i = low.indexOf('e'); if (i < 0 && low.includes('ou')) i = low.indexOf('o');
    if (i < 0) i = Math.max(...['i', 'o', 'u', 'ü'].map(v => low.lastIndexOf(v)));
    if (i < 0 || !T[low[i]]) return syl;
    return syl.slice(0, i) + T[low[i]][t - 1] + syl.slice(i + 1);
  });
}

/* Partir la frase en palabras tocables */
function tokenize(text, lang, charMode) {
  const out = [];
  if (lang === 'en') { for (const m of text.matchAll(/[A-Za-z][A-Za-z'’-]*|\s+|[^A-Za-z\s]+/g)) out.push({ t: m[0], w: /^[A-Za-z]/.test(m[0]) }); return out; }
  for (const m of text.matchAll(/[㐀-鿿〇]+|[^㐀-鿿〇]+/g)) {
    const run = m[0];
    if (!isHan(run[0])) { out.push({ t: run, w: false }); continue; }
    if (charMode) { for (const ch of run) out.push({ t: ch, w: true }); continue; }
    const B = bundledZh(); let i = 0; const cs = [...run];
    while (i < cs.length) {
      let len = Math.min(6, cs.length - i), hit = 1;
      for (; len > 1; len--) { const s = cs.slice(i, i + len).join(''); if (cedGet(s) || B.has(s)) { hit = len; break; } }
      out.push({ t: cs.slice(i, i + hit).join(''), w: true }); i += hit;
    }
  }
  return out;
}
const sentLang = t => /[㐀-鿿]/.test(t) ? 'zh' : 'en';

/* Resaltar o tapar la palabra dentro de su frase */
function findIn(s, h, lang) { if (!s || !h) return -1; return lang === 'en' ? s.toLowerCase().indexOf(h.toLowerCase()) : s.indexOf(h); }
function hlSent(s, h, lang) { const i = findIn(s, h, lang); if (i < 0) return esc(s); return esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + h.length)) + '</mark>' + esc(s.slice(i + h.length)); }
function clozeSent(s, h, lang) { const i = findIn(s, h, lang); if (i < 0) return esc(s); const gap = lang === 'zh' ? '＿'.repeat([...h].length) : '_____'; return esc(s.slice(0, i)) + '<mark class="gap">' + gap + '</mark>' + esc(s.slice(i + h.length)); }
function ctxHTML(w, mode) {
  if (!w.s) return '';
  return `<div class="ctx ${w.lang === 'zh' ? 'hz' : ''}">${mode === 'cloze' ? clozeSent(w.s, w.h, w.lang) : hlSent(w.s, w.h, w.lang)}</div>`;
}

/* ===== Agregar desde una frase ===== */
let ad = null;
function mineRows(lang) { return (S.custom[lang] || []).map((r, i) => r && r[0] ? mk(lang, 'mia', i, r) : null).filter(Boolean); }
function saveMined(lang, items, sentence, st) {
  const C = S.custom[lang] = S.custom[lang] || []; const ids = [];
  const same = h => C.findIndex(r => r && r[0] && (lang === 'en' ? r[0].toLowerCase() === h.toLowerCase() : r[0] === h));
  const s = sentence.trim() === items.map(x => x.h).join(lang === 'en' ? ' ' : '') ? '' : sentence.trim();
  for (const x of items) {
    const h = x.h.trim(); if (!h) continue;
    let k = same(h);
    const row = lang === 'zh' ? [h, numToMarks(x.py || '').trim(), (x.m || '').trim(), s, st || ''] : [h, (x.m || '').trim(), s, st || ''];
    if (k >= 0) { const old = C[k]; C[k] = row.map((v, j) => v || old[j] || ''); }
    else { C.push(row); k = C.length - 1; }
    const id = idOf(lang, 'mia', k); ids.push(id);
    if (!S.srs[id]) addCard(id);
  }
  searchIdx = null; save(); return ids;
}
/* ===== Tu lista propia: cola diaria e importación ===== */
function myPerDay() { const n = S.myPer; return n === undefined || n === null ? 5 : +n || 0; }
function bundledTwin(lang, h) { if (lang === 'zh') { const b = bundledZh().get(h); return b ? idOf('zh', b.lv, b.i) : null; } const b = bundledEn().get(enKey(h)); return b ? idOf('en', b.lv, b.i) : null; }
function myQueue(lang) { return mineRows(lang).filter(w => !card(w.id) && !(bundledTwin(lang, w.h) && card(bundledTwin(lang, w.h)))); }
function myBatch(lang) {
  const per = myPerDay(); if (!per || S.tracks[lang].level === 'mia') return [];
  S.myToday = S.myToday || {}; let b = S.myToday[lang]; const tk = todayKey();
  if (!b || b.d !== tk || b.n !== per) {
    const keep = b && b.d === tk ? b.ids.filter(id => card(id)).slice(0, per) : [];
    b = S.myToday[lang] = { d: tk, n: per, ids: keep.concat(myQueue(lang).filter(w => !keep.includes(w.id)).slice(0, per - keep.length).map(w => w.id)) }; save();
  }
  return b.ids.map(wordById).filter(Boolean);
}
const PYCH = 'a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüv0-9\'';
function parseImportLine(raw) {
  let l = String(raw || '').replace(/\*\*/g, '').replace(/^\s*(?:[-*•·▪◦]|\d+[.)])\s+/, '').trim();
  if (!l || l.length > 240 || /^#/.test(l)) return null;
  const tab = l.split('\t').map(x => x.trim());
  if (/^[㐀-鿿]/.test(l)) {
    if (tab.length > 1) { const pyish = tab[1] && /^[\sa-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü0-9']+$/i.test(tab[1]) && /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ1-5]/i.test(tab[1]); return { lang: 'zh', h: tab[0].replace(/[^㐀-鿿…]/g, ''), py: pyish ? tab[1] : '', m: pyish ? (tab[2] || '') : (tab[1] || ''), s: '', st: '' }; }
    const m = l.match(new RegExp('^([\\u3400-\\u9fff…]+)\\s*[(（]?\\s*([' + PYCH + ' ]*?)\\s*[)）]?\\s*(?:[:：=\\-–—→]+\\s*(.*))?$'));
    if (!m) { const h = (l.match(/^[㐀-鿿]+/) || [''])[0]; return h ? { lang: 'zh', h, py: '', m: '', s: '', st: '' } : null; }
    let py = (m[2] || '').trim(), mean = (m[3] || '').trim();
    if (py && !/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ1-5]/i.test(py)) { mean = mean ? py + ' ' + mean : py; py = ''; }
    return { lang: 'zh', h: m[1], py, m: mean, s: '', st: '' };
  }
  if (/[㐀-鿿]/.test(l)) return null;
  let h = l, mean = '';
  if (tab.length > 1) { h = tab[0]; mean = tab[1] || ''; }
  else { const k = l.search(/\s[-–—=:]\s|:\s|\s→\s/); if (k > 0) { h = l.slice(0, k); mean = l.slice(k).replace(/^\s*[-–—=:→]\s*/, ''); } }
  h = h.replace(/[.:;,]+$/, '').trim();
  if (!/^[A-Za-z]/.test(h) || h.split(/\s+/).length > 7 || h.length > 60) return null;
  if (!mean && h.split(/\s+/).length > 4) return null;
  return { lang: 'en', h, m: mean.trim(), s: '', st: '' };
}
function parseImport(text) {
  const out = { zh: [], en: [] };
  try { const j = JSON.parse(text); if (j && (Array.isArray(j.zh) || Array.isArray(j.en))) { (j.zh || []).forEach(r => Array.isArray(r) && r[0] && out.zh.push({ lang: 'zh', h: String(r[0]), py: String(r[1] || ''), m: String(r[2] || ''), s: String(r[3] || ''), st: String(r[4] || '') })); (j.en || []).forEach(r => Array.isArray(r) && r[0] && out.en.push({ lang: 'en', h: String(r[0]), m: String(r[1] || ''), s: String(r[2] || ''), st: String(r[3] || '') })); return out; } } catch (e) {}
  String(text || '').split(/\r?\n/).forEach(line => { const x = parseImportLine(line); if (x && x.h) out[x.lang].push(x); });
  return out;
}
async function planImport(text) {
  const p = parseImport(text), res = { zh: [], en: [], dup: 0, had: 0, fill: 0 };
  const hans = p.zh.filter(x => !x.py || !x.m).map(x => x.h).join('');
  if (hans) await loadDict(hans);
  for (const L of ['zh', 'en']) {
    const key = h => L === 'en' ? h.toLowerCase().trim() : h.trim(), seen = new Set();
    const mine = new Map((S.custom[L] || []).map((r, i) => r && r[0] ? [key(r[0]), i] : null).filter(Boolean));
    const inSrs = new Set(Object.keys(S.srs).filter(k => k.startsWith(L + '|')).map(wordById).filter(Boolean).map(w => key(w.h)));
    for (const x of p[L]) {
      const k = key(x.h); if (!k) continue;
      if (seen.has(k)) { res.dup++; continue; } seen.add(k);
      if (inSrs.has(k) || mine.has(k)) { res.had++; continue; }
      if (L === 'zh' && (!x.py || !x.m)) { const d = lookupZh(x.h); if (!x.py && d.py && !d.py.includes('?')) { x.py = d.py; res.fill++; } if (!x.m && d.m) { x.m = d.m; res.fill++; } }
      if (L === 'en' && !x.m) { const d = lookupEn(x.h); if (d.m) { x.m = d.m; res.fill++; } }
      res[L].push(x);
    }
  }
  return res;
}
function doImport(res) {
  for (const L of ['zh', 'en']) { const C = S.custom[L] = S.custom[L] || []; res[L].forEach(x => C.push(L === 'zh' ? [x.h, numToMarks(x.py || '').trim(), x.m || '', x.s || '', x.st || ''] : [x.h, x.m || '', x.s || '', x.st || ''])); }
  if (S.myToday) { delete S.myToday.zh; delete S.myToday.en; }
  searchIdx = null; save();
}
function openImport() {
  let plan = null;
  $('#dlgin').innerHTML = `<div class="row"><h2 class="sp">Importar tu lista</h2><button class="icon" id="imx" aria-label="Cerrar">${ic('x')}</button></div>
  <p class="small mute">Elige el archivo de tu lista (.json o .txt) o pega tus palabras, una por línea. Sirve “word - significado”, “**word**: significado”, “词 cí - significado” o solo la palabra. Completo pinyin y significado con el diccionario cuando falten.</p>
  <label for="imFile">Archivo</label><input type="file" id="imFile" accept=".json,.txt,.csv,.tsv,.md,text/plain,application/json">
  <label for="imText">O pega aquí</label><textarea id="imText" style="min-height:140px" placeholder="Wary - cauteloso, receloso&#10;催 cuī - apresurar, meter prisa"></textarea>
  <div class="row" style="margin-top:10px"><button class="btn pri" id="imGo">Revisar</button><span class="small mute" id="imSt"></span></div>
  <div id="imOut" style="margin-top:12px"></div>`;
  const run = async text => {
    $('#imSt').textContent = 'Leyendo…'; plan = await planImport(text); $('#imSt').textContent = '';
    const n = plan.zh.length + plan.en.length, per = myPerDay();
    const prev = (L, xs) => xs.slice(0, 6).map(x => `<div class="small"><b class="${L === 'zh' ? 'hz' : ''}">${esc(x.h)}</b> ${L === 'zh' ? esc(x.py || '') : ''} · ${x.m ? esc(x.m) : '<span class="mute">sin significado</span>'}</div>`).join('');
    $('#imOut').innerHTML = n ? `<div class="card"><p style="margin-top:0"><b>${plan.zh.length}</b> en chino y <b>${plan.en.length}</b> en inglés listas para entrar.${plan.had ? ` ${plan.had} ya estaban en tus palabras o en tu repaso.` : ''}${plan.dup ? ` ${plan.dup} repetidas en la lista.` : ''}</p>
      ${plan.zh.length ? `<div class="eyebrow">Chino</div>${prev('zh', plan.zh)}` : ''}${plan.en.length ? `<div class="eyebrow" style="margin-top:8px">Inglés</div>${prev('en', plan.en)}` : ''}
      <p class="small mute">Van a Mis palabras. ${per ? `En Aprender, cuando termines las nuevas del día del HSK o del inglés, te llegan ${per} de tu lista por idioma.` : 'Ahora tienes “Palabras de tu lista por día” en 0; cámbialo en Ajustes para que te lleguen en Aprender.'}</p>
      <button class="btn pri" id="imOk">${ic('plus')}Importar ${n}</button></div>` : '<p class="mute">No encontré palabras nuevas en ese texto.</p>';
    const ok = $('#imOk'); if (ok) ok.onclick = () => { doImport(plan); $('#dlg').close(); toast(`Listo: ${plan.zh.length} en chino y ${plan.en.length} en inglés en Mis palabras.`, 4500); miTab = 'mias'; miLang = plan.zh.length ? 'zh' : 'en'; go('mias'); };
  };
    $('#imx').onclick = () => $('#dlg').close();
  $('#imGo').onclick = () => { const t = $('#imText').value; if (!t.trim()) { toast('Pega tu lista o elige un archivo.'); return; } run(t); };
  $('#imFile').onchange = e => { const f = e.target.files && e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => run(String(r.result || '')); r.readAsText(f); };
  if (!$('#dlg').open) $('#dlg').showModal();
}
function openAdd(pre) {
  ad = { lang: S.lang, text: '', toks: [], sel: new Set(), charMode: false, edit: {}, st: '', saved: [], busy: false };
  if (pre) Object.assign(ad, pre);
  $('#dlgin').innerHTML = ''; drawAdd(); $('#dlg').showModal(); setTimeout(() => { const t = $('#fzText'); if (!t) return; if (getComputedStyle(t).display === 'none') { t.insertAdjacentHTML('afterend', '<p class="small" style="color:var(--red)">Una extensión del navegador (como un bloqueador de anuncios) está ocultando el cuadro de texto. Desactívala para este sitio y recarga.</p>'); return; } if (!ad.text) t.focus(); }, 40);
}
function adGroups() {
  const g = []; let cur = null;
  if (ad.whole && ad.text.trim()) g.push({ h: ad.text.trim().replace(/[。.!！?？]+$/, ''), from: 0, to: ad.toks.length - 1, whole: true });
  else
  ad.toks.forEach((tk, i) => {
    if (ad.sel.has(i)) { if (cur) { cur.h += (ad.lang === 'en' ? ' ' : '') + tk.t; cur.to = i; } else { cur = { h: tk.t, from: i, to: i }; g.push(cur); } }
    else if (tk.w || ad.lang === 'zh' || tk.t.trim()) cur = null;
  });
  return g.map(x => { const e = ad.edit[x.h] || {}; const lk = x.whole ? { from: 'frase completa', m: '', py: ad.lang === 'zh' ? ad.toks.filter(t => t.w).map(t => lookupZh(t.t).py || '').join(' ').replace(/\s+/g, ' ').trim() : '' } : ad.lang === 'zh' ? lookupZh(x.h) : lookupEn(x.h); return Object.assign(x, { lk, py: e.py !== undefined ? e.py : lk.py, m: e.m !== undefined ? e.m : lk.m }); });
}
async function retok() {
  const t = ad.text.trim(); if (!t) { ad.toks = []; ad.sel = new Set(); return drawAdd(); }
  if (ad.lang === 'zh') await loadDict(t);
  ad.toks = tokenize(ad.text, ad.lang, ad.charMode); ad.sel = new Set(); ad.whole = false;
  const words = ad.toks.filter(x => x.w);
  if (words.length === 1) ad.sel.add(ad.toks.indexOf(words[0]));
  drawAdd();
}
function drawAdd() {
  const L = ad.lang, groups = adGroups(), noAI = inClaude() || !aiReady();
  const restHTML = `
  ${ad.toks.length ? `<label>2. Toca las palabras que no sabes</label>
  <div class="toks ${L === 'zh' ? 'hz' : ''}" id="fzToks">${ad.toks.map((tk, i) => tk.w ? `<button class="tok ${ad.sel.has(i) ? 'on' : ''}" data-t="${i}">${esc(tk.t)}</button>` : `<span class="sep">${esc(tk.t)}</span>`).join('')}</div>
  <div class="row" style="margin-top:8px"><button class="btn sm" id="fzAll">${ic('plus')}Guardar la frase completa</button><span class="xs mute">como una sola tarjeta</span></div>
  <p class="xs mute" style="margin:6px 0 0">Toca dos seguidas para guardarlas juntas (${L === 'zh' ? 'por ejemplo una palabra de dos caracteres' : 'por ejemplo un phrasal verb como “fell through”'}).${L === 'zh' ? ` <button class="linkish" id="fzChars">${ad.charMode ? 'Volver a palabras' : 'Separar en caracteres'}</button>` : ''}</p>` : ''}
  ${groups.length ? `<label>3. Revisa ${groups.length === 1 ? 'la palabra' : 'las ' + groups.length + ' palabras'}</label>
  <div class="fzw">${groups.map((g, k) => `<div class="fzrow" data-k="${k}">
    <div class="row"><b class="${L === 'zh' ? 'hz' : ''}" style="font-size:${L === 'zh' ? 26 : 19}px">${esc(g.h)}</b>${g.lk.from ? `<span class="tag jade">${esc(g.lk.from)}</span>` : `<span class="tag">${g.m ? 'tuya' : 'no está en el diccionario'}</span>`}<span class="sp"></span><button class="icon" data-say="${k}" aria-label="Escuchar">${ic('vol')}</button></div>
    ${L === 'zh' ? `<div class="grid2" style="gap:8px"><div><input type="text" data-f="py" value="${esc(g.py)}" placeholder="pinyin (ban4 o bàn)" aria-label="Pinyin"></div><div><input type="text" data-f="m" value="${esc(g.m)}" placeholder="Significado" aria-label="Significado"></div></div>
      ${g.lk.readings && g.lk.readings.length > 1 ? `<div class="chips" style="margin-top:6px">${g.lk.readings.map((r, j) => `<button class="chip sm" data-rd="${j}" aria-pressed="${r.py === g.py}">${esc(r.py)}</button>`).join('')}<span class="xs mute">otra lectura</span></div>` : ''}
      ${g.lk.hint && !g.m ? `<p class="xs mute" style="margin:6px 0 0">Por carácter: ${esc(g.lk.hint)}</p>` : ''}`
      : `<input type="text" data-f="m" value="${esc(g.m)}" placeholder="Qué significa aquí (en español o inglés)" aria-label="Significado">`}
  </div>`).join('')}</div>
  <label for="fzSt">Traducción de la frase <span class="mute">(opcional)</span></label>
  <input type="text" id="fzSt" value="${esc(ad.st)}" placeholder="${L === 'zh' ? 'Qué dice la frase completa' : 'Qué dice la frase en español'}">
  <div class="row" style="margin-top:12px"><button class="btn pri" id="fzSave">${ic('plus')}${groups.length === 1 ? 'Guardar y repasar' : 'Guardar ' + groups.length + ' y repasar'}</button><button class="btn" id="fzAI" ${noAI ? 'disabled' : ''}>${ic('spark')}Completar con IA</button></div>
  ${inClaude() ? '<p class="xs mute" style="margin-top:6px">La IA gratis solo funciona en la versión de tu computadora. Aquí el diccionario llena lo que puede y tú escribes el resto.</p>' : !aiReady() ? '<p class="xs mute" style="margin-top:6px">Conecta Groq o Gemini en Ajustes para completar significados y traducciones con IA.</p>' : ''}
  <div class="ai" id="fzOut"></div>` : (ad.toks.length ? '' : `<div class="row" style="margin-top:10px"><button class="btn pri" id="fzGo">Siguiente</button></div>`)}
  ${ad.saved.length ? `<div class="soft" style="margin-top:14px;padding:10px 14px"><b>Guardadas ahora:</b> <span class="${L === 'zh' ? 'hz' : ''}">${ad.saved.map(esc).join(' · ')}</span><div class="xs mute">Ya están en Repasar con su frase. Pega otra frase arriba para seguir.</div><button class="btn sm" data-go="mias" style="margin-top:8px">${ic('bookmark')}Ver Mis palabras</button></div>` : ''}`;
  let ta = $('#dlgin #fzText');
  if (!ta) {
    $('#dlgin').innerHTML = `<div class="row"><h2 class="sp" style="margin:0">Agregar desde una frase</h2><button class="icon" id="fzx" aria-label="Cerrar">${ic('x')}</button></div>
  <div class="row" style="margin-top:10px"><div class="seg" role="group" aria-label="Idioma de la frase"><button class="hz" data-al="zh" aria-pressed="${L === 'zh'}">中文</button><button data-al="en" aria-pressed="${L === 'en'}">English</button></div><span class="small mute sp" id="fzHint">${L === 'zh' ? 'Pinyin y significado salen del diccionario.' : 'The app keeps the whole sentence for context.'}</span></div>
  <label for="fzText">1. Pega la frase donde la encontraste</label>
  <textarea id="fzText" class="${L === 'zh' ? 'hz' : ''}" style="min-height:70px;font-size:18px" placeholder="${L === 'zh' ? '例：我们要把这个计划落实到每个人。' : 'Ex.: She couldn’t fathom why the deal fell through.'}">${esc(ad.text)}</textarea><div id="fzDyn"></div>`;
    ta = $('#fzText'); let tmr, comp = false;
    $('#fzx').onclick = () => { $('#dlg').close(); render(); };
    $$('[data-al]').forEach(b => b.onclick = () => { ad.lang = b.dataset.al; ad.edit = {}; retok(); });
    ta.addEventListener('compositionstart', () => { comp = true; });
    ta.addEventListener('compositionend', () => { comp = false; ta.oninput(); });
    ta.oninput = () => { ad.text = ta.value; if (comp) return; const l2 = sentLang(ta.value); if (ta.value.trim() && l2 !== ad.lang) ad.lang = l2; clearTimeout(tmr); tmr = setTimeout(() => { if (!comp) retok(); }, 600); };
    ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !comp) { e.preventDefault(); clearTimeout(tmr); retok(); } };
  } else {
    $$('[data-al]').forEach(b => b.setAttribute('aria-pressed', b.dataset.al === L));
    ta.className = L === 'zh' ? 'hz' : '';
    ta.placeholder = L === 'zh' ? '例：我们要把这个计划落实到每个人。' : 'Ex.: She couldn’t fathom why the deal fell through.';
    const hn = $('#fzHint'); if (hn) hn.textContent = L === 'zh' ? 'Pinyin y significado salen del diccionario.' : 'The app keeps the whole sentence for context.';
    if (document.activeElement !== ta && ta.value !== ad.text) ta.value = ad.text;
  }
  $('#fzDyn').innerHTML = restHTML;
  const go = $('#fzGo'); if (go) go.onclick = () => retok();
  const tk = $('#fzToks'); if (tk) tk.onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; const i = +b.dataset.t; ad.whole = false; ad.sel.has(i) ? ad.sel.delete(i) : ad.sel.add(i); drawAdd(); };
  const aal = $('#fzAll'); if (aal) aal.onclick = () => { const ws = ad.toks.map((t, i) => t.w ? i : -1).filter(i => i >= 0); if (!ws.length) return; ad.sel = new Set(ws); ad.whole = true; drawAdd(); const b2 = $('#fzSave'); if (b2) b2.scrollIntoView({ block: 'center' }); };
  const chb = $('#fzChars'); if (chb) chb.onclick = () => { ad.charMode = !ad.charMode; retok(); };
  $$('.fzrow').forEach(row => {
    const g = groups[+row.dataset.k];
    $$('[data-f]', row).forEach(inp => {
      inp.oninput = () => { ad.edit[g.h] = Object.assign({ py: g.py, m: g.m }, ad.edit[g.h], { [inp.dataset.f]: inp.value }); };
      if (inp.dataset.f === 'py') inp.onblur = () => { const v = numToMarks(inp.value); if (v !== inp.value) { inp.value = v; ad.edit[g.h] = Object.assign({ py: g.py, m: g.m }, ad.edit[g.h], { py: v }); } };
    });
    $$('[data-rd]', row).forEach(b => b.onclick = () => { const r = g.lk.readings[+b.dataset.rd]; ad.edit[g.h] = { py: r.py, m: r.m }; drawAdd(); });
    const sy = $('[data-say]', row); if (sy) sy.onclick = () => speak(g.h, L);
  });
  const st = $('#fzSt'); if (st) st.oninput = () => { ad.st = st.value; };
  const sv = $('#fzSave'); if (sv) sv.onclick = () => {
    const gs = adGroups(); if (!gs.length) return;
    saveMined(L, gs, ad.text, ad.st); miLang = L; miTab = 'mias';
    ad.saved.push(...gs.map(x => x.h)); toast(gs.length === 1 ? 'Guardada con su frase. Ya está en Repasar.' : gs.length + ' palabras guardadas con su frase. Ya están en Repasar.');
    Object.assign(ad, { text: '', toks: [], sel: new Set(), edit: {}, st: '', charMode: false, whole: false }); const tx = $('#fzText'); if (tx) tx.value = ''; drawAdd(); renderNav(); setTimeout(() => $('#fzText') && $('#fzText').focus(), 30);
  };
  const ab = $('#fzAI'); if (ab) ab.onclick = () => adFill(false);
  /* Con la IA configurada, lo que falta se llena solo: significado de las palabras que no están en el diccionario y la traducción de la frase */
  clearTimeout(adAutoT);
  if (!noAI && groups.length && !ad.busy && (groups.some(g => !String(g.m || '').trim()) || !ad.st.trim())) {
    const key = ad.lang + '|' + ad.text + '|' + groups.map(g => g.h).join('|');
    if (ad.autoKey !== key) adAutoT = setTimeout(() => { if ($('#dlg').open && $('#fzAI') && ad.autoKey !== key) { ad.autoKey = key; adFill(true); } }, 900);
  }
}
let adAutoT = 0;
async function adFill(auto) {
  const L = ad.lang, gs = adGroups(), ab = $('#fzAI'), out = $('#fzOut');
  if (!gs.length || ad.busy) return; ad.busy = true; if (ab) ab.disabled = true;
  if (out) out.innerHTML = auto ? '<p class="small mute" style="margin:0">Completando con IA…</p>' : SHIM;
  const text = ad.text, ask = L === 'zh'
    ? `Frase: "${text}". Palabras: ${gs.map(x => x.h).join(', ')}. Devuelve SOLO JSON: {"translation":"traducción natural de la frase al español","words":[{"word":"…","pinyin":"pinyin con tildes según el contexto","meaning":"significado en español en ESTA frase, máximo 8 palabras"}]}`
    : `Sentence: "${text}". Words: ${gs.map(x => x.h).join(', ')}. Return ONLY JSON: {"translation":"traducción natural al español","words":[{"word":"…","meaning":"significado en español en ESTA frase, máximo 8 palabras"}]}`;
  try {
    const t = await ai([{ role: 'user', content: ask }], 'Eres un diccionario preciso. Responde solo con JSON válido, sin texto extra.');
    const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
    ad.busy = false;
    if (ad.text !== text || ad.lang !== L || !$('#dlg').open || !$('#fzDyn')) return;
    const ae = document.activeElement;
    for (const x of j.words || []) {
      const g = gs.find(y => y.h === x.word) || gs[(j.words || []).indexOf(x)]; if (!g) continue;
      const py = x.pinyin ? numToMarks(x.pinyin) : g.py, m = x.meaning || g.m;
      if (!auto) { ad.edit[g.h] = { py, m }; continue; }
      /* Solo rellena lo vacío: lo que ya escribiste o vino del diccionario se queda */
      const e = Object.assign({ py: g.py, m: g.m }, ad.edit[g.h]);
      if (!String(e.m || '').trim()) e.m = m;
      if (!String(e.py || '').trim() && L === 'zh') e.py = py;
      ad.edit[g.h] = e;
    }
    if (j.translation && !ad.st.trim()) ad.st = j.translation;
    if (auto && ae && ae.closest && ae.closest('#fzDyn') && /^(INPUT|TEXTAREA)$/.test(ae.tagName)) {
      /* No te quita el cursor si estás escribiendo: pone el texto en los campos vacíos sin redibujar */
      $$('.fzrow').forEach(row => { const g = adGroups()[+row.dataset.k]; if (!g) return; $$('[data-f]', row).forEach(inp => { if (inp !== ae && !inp.value.trim()) inp.value = g[inp.dataset.f] || ''; }); });
      const st = $('#fzSt'); if (st && st !== ae && !st.value.trim()) st.value = ad.st;
      if (ab) ab.disabled = false; const o = $('#fzOut'); if (o) o.innerHTML = '';
    } else drawAdd();
  } catch (er) {
    ad.busy = false; const b = $('#fzAI'); if (b) b.disabled = false;
    const o = $('#fzOut'); if (o) o.innerHTML = `<p class="small" style="color:var(--red)">${esc(er.message || 'No pude completar con IA.')}${auto ? ' Puedes tocar “Completar con IA” para probar otra vez.' : ''}</p>`;
  }
}

/* ===== MIS PALABRAS ===== */
let miQ = '', miEdit = null, miLang = null, miTab = 'mias';
function deckRows(lang) { return Object.keys(S.srs).filter(k => k.startsWith(lang + '|')).map(wordById).filter(Boolean).sort((a, b) => S.srs[a.id].d - S.srs[b.id].d); }
function miWordHTML(w, L, size) {
  const r = L === 'zh' && rubyHTML(w.h, w.py);
  return r ? `<span class="hz" style="font-size:${size}px;font-weight:700">${r}</span>` : `<span class="${L === 'zh' ? 'hz' : ''}" style="font-size:${L === 'zh' ? size : Math.round(size * 0.72)}px;font-weight:700">${esc(w.h)}</span> ${L === 'zh' ? pyHTML(w.py) : ''}`;
}
function rMias() {
  if (!miLang) miLang = !mineRows(S.lang).length && mineRows(S.lang === 'zh' ? 'en' : 'zh').length ? (S.lang === 'zh' ? 'en' : 'zh') : S.lang;
  const L = miLang, q = miQ.trim().toLowerCase();
  const cnt = { zh: mineRows('zh').length, en: mineRows('en').length }, dk = { zh: deckRows('zh').length, en: deckRows('en').length };
  const rows = miTab === 'mias' ? mineRows(L).reverse() : deckRows(L);
  const vis = (q ? rows.filter(w => (w.h + ' ' + w.m + ' ' + (w.s || '') + ' ' + w.py).toLowerCase().includes(q)) : rows).slice(0, 300);
  const due = id => { const c = S.srs[id]; if (!c) return 'por aprender'; const d = c.d - Date.now(); return d <= 0 ? 'toca hoy' : 'en ' + fmtIvl(Math.ceil(d / DAY)); };
  const n = k => `${k} ${k === 1 ? 'palabra' : 'palabras'}`;
  const empty = miTab === 'mias'
    ? `<div class="card empty"><div class="hz">句</div><h2 style="margin-top:12px">Todavía no guardas palabras en ${L === 'zh' ? 'chino' : 'inglés'}</h2><p class="mute">Cuando leas o escuches algo que no entiendes, pega la frase, toca la palabra y aparece aquí con su frase para repasarla en contexto.</p>${cnt[L === 'zh' ? 'en' : 'zh'] ? `<p class="small">Tienes ${n(cnt[L === 'zh' ? 'en' : 'zh'])} en ${L === 'zh' ? 'inglés' : 'chino'}. <button class="linkish" data-ml="${L === 'zh' ? 'en' : 'zh'}">Verlas</button></p>` : ''}<button class="btn pri" data-act="add">${ic('plus')}Agregar la primera</button></div>`
    : `<div class="card empty"><h2>Tu repaso en ${L === 'zh' ? 'chino' : 'inglés'} está vacío</h2><p class="mute">Las palabras que pasas a repaso desde Aprender, Buscar o una frase salen aquí.</p></div>`;
  $('#v-mias').innerHTML = `<div class="head"><div class="sp"><div class="eyebrow">Tu lista guardada</div><h1>Mis palabras</h1></div><div class="row"><button class="btn" id="miImp">${ic('dl')}Importar lista</button><button class="btn pri" data-act="add">${ic('plus')}Agregar desde una frase</button></div></div>
  <div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:10px">
    <div class="seg" role="group" aria-label="Idioma"><button class="hz" data-ml="zh" aria-pressed="${L === 'zh'}">中文 · ${miTab === 'mias' ? cnt.zh : dk.zh}</button><button data-ml="en" aria-pressed="${L === 'en'}">English · ${miTab === 'mias' ? cnt.en : dk.en}</button></div>
    <div class="seg" role="group" aria-label="Qué lista"><button data-mt="mias" aria-pressed="${miTab === 'mias'}">De mis frases</button><button data-mt="mazo" aria-pressed="${miTab === 'mazo'}">Todo mi repaso</button></div>
  </div>
  <p class="small mute" style="margin:0 0 10px">${miTab === 'mias' ? `Las que guardaste o importaste: ${n(rows.length)}.${myQueue(L).length ? ` ${myQueue(L).length} esperan; ${myPerDay() ? `te llegan ${myPerDay()} por día en Aprender después de las del ${L === 'zh' ? 'HSK' : 'inglés'}, o tócalas aquí para aprenderlas ya.` : 'pon cuántas quieres por día en Ajustes.'}` : ''}` : `Todas las palabras en tu repaso, también las del HSK o del nivel de inglés: ${n(rows.length)}, primero las que tocan antes.`}</p>
  ${rows.length ? `<input type="search" id="miq" value="${esc(miQ)}" placeholder="Buscar en esta lista" style="margin-bottom:12px">` : ''}
  <div class="stack" id="miList">${miTab === 'mazo' ? vis.map(w => `<div class="card mine" data-id="${w.id}"><div class="row"><div class="sp">${miWordHTML(w, L, 24)}<div>${w.m ? esc(w.m) : '<span class="mute">Sin significado</span>'}</div><span class="tag" style="margin-top:4px">${esc(w.level === 'mia' ? 'De tus frases' : levelName(L, w.level))}</span></div><span class="tag">${due(w.id)}</span><button class="icon" data-mi="say" aria-label="Escuchar">${ic('vol')}</button></div></div>`).join('') || (rows.length ? '<p class="mute">Nada coincide con tu búsqueda.</p>' : empty)
  : vis.map(w => miEdit === w.id ? `<div class="card mine" data-id="${w.id}">
      <label>Palabra</label><input type="text" data-e="h" value="${esc(w.h)}" class="${L === 'zh' ? 'hz' : ''}">
      ${L === 'zh' ? `<label>Pinyin</label><input type="text" data-e="py" value="${esc(w.py)}">` : ''}
      <label>Significado</label><input type="text" data-e="m" value="${esc(w.m)}">
      <label>Frase</label><textarea data-e="s" class="${L === 'zh' ? 'hz' : ''}" style="min-height:60px">${esc(w.s || '')}</textarea>
      <label>Traducción de la frase</label><input type="text" data-e="st" value="${esc(w.st || '')}">
      <div class="row" style="margin-top:10px"><button class="btn pri sm" data-mi="ok">Guardar</button><button class="btn sm" data-mi="cancel">Cancelar</button><span class="sp"></span><button class="btn sm ghost" data-mi="del" style="color:var(--red)">Borrar</button></div>
    </div>` : `<div class="card mine" data-id="${w.id}">
      <div class="row"><div class="sp">${miWordHTML(w, L, 28)}<div>${w.m ? esc(w.m) : '<span class="mute">Sin significado todavía</span>'}</div></div><span class="tag">${due(w.id)}</span></div>
      ${w.s ? `<div class="ctx ${L === 'zh' ? 'hz' : ''}" style="margin-top:8px">${hlSent(w.s, w.h, L)}</div>${w.st ? `<div class="small mute">${esc(w.st)}</div>` : ''}` : ''}
      <div class="row" style="margin-top:8px"><button class="btn sm" data-mi="say">${ic('vol')}Palabra</button>${w.s ? `<button class="btn sm" data-mi="sent">${ic('vol')}Frase</button>` : ''}${S.srs[w.id] ? '' : `<button class="btn sm" data-mi="learn">${ic('plus')}Pasar a repaso</button>`}<span class="sp"></span><button class="btn sm ghost" data-mi="edit">${ic('pen')}Editar</button></div>
    </div>`).join('') || (rows.length ? '<p class="mute">Nada coincide con tu búsqueda.</p>' : empty)}</div>
  ${vis.length === 300 && rows.length > 300 ? '<p class="small mute">Se muestran 300. Usa la búsqueda para encontrar el resto.</p>' : ''}`;
  $$('[data-ml]', $('#v-mias')).forEach(b => b.onclick = () => { miLang = b.dataset.ml; miEdit = null; miQ = ''; rMias(); });
  $('#miImp').onclick = () => openImport();
  $$('[data-mt]', $('#v-mias')).forEach(b => b.onclick = () => { miTab = b.dataset.mt; miEdit = null; miQ = ''; rMias(); });
  const qi = $('#miq'); if (qi) qi.oninput = () => { miQ = qi.value; const p = qi.selectionStart; rMias(); const nq = $('#miq'); nq.focus(); nq.setSelectionRange(p, p); };
  $('#miList').onclick = e => {
    const b = e.target.closest('[data-mi]'); if (!b) return; const id = b.closest('[data-id]').dataset.id, w = wordById(id), i = +id.split('|')[2], a = b.dataset.mi;
    if (a === 'say') speak(w.h, L); else if (a === 'sent') speak(w.s, L);
    else if (a === 'learn') { addCard(id); toast('En tu repaso desde hoy.'); rMias(); }
    else if (a === 'edit') { miEdit = id; rMias(); }
    else if (a === 'cancel') { miEdit = null; rMias(); }
    else if (a === 'ok') { const f = k => { const el = $(`[data-id="${id}"] [data-e="${k}"]`); return el ? el.value.trim() : ''; }; const h = f('h'); if (!h) return toast('La palabra no puede quedar vacía.'); S.custom[L][i] = L === 'zh' ? [h, numToMarks(f('py')), f('m'), f('s'), f('st')] : [h, f('m'), f('s'), f('st')]; delete S.mean[id]; miEdit = null; searchIdx = null; save(); toast('Guardado.'); rMias(); }
    else if (a === 'del') { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Toca otra vez para borrar'; return; } S.custom[L][i] = L === 'zh' ? ['', '', '', '', ''] : ['', '', '', '']; delete S.srs[id]; delete S.mn[id]; delete S.notes[id]; delete S.mean[id]; miEdit = null; searchIdx = null; save(); toast('Borrada.'); render(); }
  };
}

/* ===== EJEMPLOS Y DESGLOSE (sin salir de la app) ===== */
const EX_AUDIO = 'https://raw.githubusercontent.com/no7z/hsk-sentences-audio/main/dist/audio/';
async function exFor(h) {
  await loadScript('ex-idx.js').catch(() => {});
  const ids = ((window.EXI && EXI[h]) || '').split(',').filter(Boolean);
  const lvs = [...new Set(ids.map(x => x.split('.')[0]))];
  await Promise.all(lvs.map(l => loadScript('ex-' + l + '.js').catch(() => {})));
  return ids.map(x => { const [l, k] = x.split('.'); const r = window.EXS && EXS[l] && EXS[l][+k]; return r ? { lv: +l, zh: r[0], py: r[1], en: r[2], gp: r[3], a: r[4], toks: r[5] } : null; }).filter(Boolean);
}
let exAudio = null;
function playEx(a, text, slow) {
  stopAudio(); spTok++;
  if (!a || /claude|claudeusercontent/.test(location.hostname)) return speak(text, 'zh', slow);
  const ea = new Audio(EX_AUDIO + a + (slow ? '_slow' : '') + '.mp3'); exAudio = ea;
  const dk = duckOk(); if (dk) { ea.onplaying = () => { if (exAudio === ea) duckOn(isFinite(ea.duration) ? Math.max(5000, (ea.duration + 1.5) * 1000) : 20000); }; ea.onended = () => { if (exAudio === ea) duckOff(120); }; ea.onpause = () => { if (exAudio === ea) duckOff(120); }; }
  ea.onerror = () => { if (dk) duckOff(0); speak(text, 'zh', slow); };
  try { const pp = exAudio.play(); if (pp && pp.catch) pp.catch(() => speak(text, "zh", slow)); } catch (e) { speak(text, "zh", slow); }
}
async function exInto(el, w, n) {
  if (!el) return;
  let xs = [];
  try { xs = (await exFor(w.h)).slice(0, n); } catch (e) {}
  if (!el.isConnected) return;
  if (!xs.length) { el.innerHTML = n > 1 ? `<p class="small mute" style="margin:4px 0">Aún no hay ejemplos para esta palabra.${aiReady() ? ' Usa “Explicación completa” para que la IA te dé dos.' : ''}</p>` : ''; return; }
  el.innerHTML = xs.map((x, i) => `<div class="exs">${rubyHTML(x.zh, x.py, w.h) ? `<div class="ctx hz rbs" style="margin:6px 0 2px">${rubyHTML(x.zh, x.py, w.h)}</div>` : `<div class="ctx hz" style="margin:6px 0 2px">${hlSent(x.zh, w.h, 'zh')}</div><div class="small">${pyHTML(x.py)}</div>`}<div class="small mute">${esc(x.en)}</div>${x.gp ? `<div class="xs" style="margin-top:4px"><span class="tag">Gramática</span> ${esc(x.gp)}</div>` : ''}<div class="row" style="margin-top:6px;gap:6px"><button class="btn sm" data-exp="${i}">${ic('vol')}Oír</button><button class="btn sm" data-exs="${i}">${ic('slow')}Lento</button><span class="xs mute">HSK ${x.lv > 6 ? '7-9' : x.lv}</span></div>${x.toks && x.toks.length ? `<details style="margin-top:6px"><summary class="xs">Palabra por palabra</summary><div class="xs" style="margin-top:4px;line-height:1.7">${x.toks.map(t => `<span style="white-space:nowrap;margin-right:10px"><b class="hz">${rubyHTML(t[0], t[1]) || esc(t[0]) + ' ' + esc(t[1])}</b> · ${esc(t[2])}</span>`).join(' ')}</div></details>` : ''}</div>`).join('');
  el.onclick = e => { const b = e.target.closest('[data-exp],[data-exs]'); if (!b) return; const x = xs[+(b.dataset.exp ?? b.dataset.exs)]; playEx(x.a, x.zh, b.dataset.exs !== undefined); };
}
function aiReady() { try { return !!((S.ai.provider === 'groq' && S.ai.groqKey) || (S.ai.provider === 'gemini' && S.ai.geminiKey) || S.ai.provider === 'ollama'); } catch (e) { return false; } }
function bestReading(c) {
  const rs = cedGet(c); if (!rs) return null;
  const bad = d => /^(surname|variant of|old variant|see |abbr\.|used in|\(old\)|Japanese variant|erhua variant)/i.test(d);
  const sc = e => (/^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]/.test(e[0]) ? 2 : 0) + (bad(e[1]) ? 0 : 2);
  let best = rs[0]; for (const e of rs) if (sc(e) > sc(best)) best = e; return best;
}
async function zhCharsInto(el, w) {
  if (!el) return;
  const chars = [...new Set([...w.h].filter(isHan))];
  await loadDict(chars.join(''));
  if (!el.isConnected) return;
  const all = []; for (const lv of ['1-3', '4', '5', '6']) list('zh', lv).forEach(r => r && r[0] && all.push(r));
  const other = cedGet(w.h) && cedGet(w.h).filter(r => r[0].toLowerCase() !== (w.py || '').toLowerCase());
  el.innerHTML = chars.map(c => { const b = bestReading(c); const rel = all.filter(r => r[0] !== w.h && r[0].includes(c)).sort((a, b2) => a[0].length - b2[0].length).slice(0, 5); return `<div style="display:flex;gap:12px;align-items:flex-start;margin:8px 0"><div class="hz" style="font-size:34px;line-height:1;min-width:40px;text-align:center;color:var(--text)">${esc(c)}</div><div style="flex:1"><div style="color:var(--text)"><b>${esc(b ? b[0] : '')}</b> ${esc(b ? b[1].split(';').slice(0, 3).join(';') : '')}</div>${rel.length ? `<div class="xs" style="margin-top:2px">También en: ${rel.map(r => `<span class="hz">${esc(r[0])}</span> ${esc(r[1])}`).join(' · ')}</div>` : ''}</div></div>`; }).join('')
    + (other && other.length ? `<div class="xs" style="margin-top:6px">Otras lecturas de ${esc(w.h)}: ${other.slice(0, 3).map(r => `<b>${esc(r[0])}</b> ${esc(r[1].split(';').slice(0, 2).join(';'))}`).join(' · ')}</div>` : '');
}

/* ===== LIBRO HSK (HSK Standard Course, por lección) ===== */
const BK = () => window.HSKBOOK || { books: [], L: {} };
function isBookLv(lv) { return typeof lv === 'string' && /^b\d-\d\d$/.test(lv); }
function bookOf(key) { return BK().books.find(b => b[2].includes(key)) || null; }
function lessonName(key) { const b = bookOf(key); return (b ? (b[0] === '6' ? b[1] : 'Libro ' + b[1]) : 'Libro HSK') + ' · Lección ' + (+key.split('-')[1]); }
const BJUNK = /^(surname|(old )?variant of|abbr\.|\(buscar|.*buscar en pleco)/i;
function lessonWords(key) {
  return list('zh', key).map((r, i) => {
    if (!r || !r[0]) return null;
    const tw = bundledTwin('zh', r[0]), w = tw && wordById(tw);
    if (w) { if ((!w.m || BJUNK.test(w.m)) && r[2]) w.m = r[2]; w.bk = r; return w; }
    const x = mk('zh', key, i, r); x.bk = r; return x;
  }).filter(Boolean);
}
function fixBookMeanings(key) {
  list('zh', key).forEach(r => { const tw = r && r[0] && bundledTwin('zh', r[0]); if (!tw || S.mean[tw]) return; const w = wordById(tw); if (w && (!w.m || BJUNK.test(w.m)) && r[2]) S.mean[tw] = r[2]; });
  zhIdx = null;
}
function studyLesson(key) {
  const t = S.tracks.zh;
  if (!isBookLv(t.level)) S.bookBack = { level: t.level, day: t.day, per: t.per };
  fixBookMeanings(key);
  t.level = key; t.day = 1; t.per = list('zh', key).length || 10; S.lang = 'zh';
  learnDay = null; selW = 0; save();
  $$('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === 'zh'));
  go('aprender');
}
function backToPlan() {
  const t = S.tracks.zh, b = S.bookBack || { level: '1-3', day: 1, per: 70 };
  t.level = b.level; t.day = b.day; t.per = b.per; delete S.bookBack; learnDay = null; selW = 0; save(); go('aprender');
}
function nextLesson(key) { const all = BK().books.flatMap(b => b[2]); return all[all.indexOf(key) + 1] || null; }
function bookBanner() {
  const t = S.tracks.zh; if (S.lang !== 'zh' || !isBookLv(t.level)) return '';
  const ws = lessonWords(t.level), got = ws.filter(w => card(w.id)).length, nx = nextLesson(t.level), back = S.bookBack;
  return `<div class="card" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><p class="small" style="margin:0;flex:1;min-width:220px"><b>Estás estudiando ${esc(lessonName(t.level))}.</b> Llevas ${got} de ${ws.length} palabras.${got === ws.length && nx ? ' Ya terminaste esta lección.' : ''}</p>
  <button class="btn sm" id="bkSee">Ver la lección</button>${got === ws.length && nx ? `<button class="btn sm pri" id="bkNext">Siguiente lección</button>` : ''}<button class="btn sm ghost" id="bkBack">Volver a ${esc(back ? levelName('zh', back.level) + ', día ' + back.day : 'tu plan')}</button></div>`;
}
function bindBookBanner() {
  const t = S.tracks.zh, a = $('#bkSee'), n = $('#bkNext'), b = $('#bkBack');
  if (a) a.onclick = () => { bkLes = t.level; bkSel = (bookOf(t.level) || [])[0] || bkSel; go('libro'); };
  if (n) n.onclick = () => studyLesson(nextLesson(t.level));
  if (b) b.onclick = backToPlan;
}
let bkSel = '1', bkLes = null, bkGramMap = null;
function lessonGrammar() {
  if (bkGramMap) return bkGramMap;
  const G = window.GRAM || [], all = BK().books.flatMap(b => b[2]), map = {};
  for (const p of G) {
    const key = p[6]; if (!key) continue;
    const hit = all.find(k => { const lv = +k[1]; return lv >= p[1] - 1 && lv <= p[1] + 1 && list('zh', k).some(r => r[0] === key || (key.length > 1 && r[0].includes(key))); });
    if (hit) (map[hit] = map[hit] || []).push(p);
  }
  return (bkGramMap = map);
}
let bookRd = null;
function bookRdStore() { if (!bookRd) { try { bookRd = JSON.parse(localStorage.getItem('bambu-book-rd')) || {}; } catch (e) { bookRd = {}; } } return bookRd; }
function bookRdSave() { try { localStorage.setItem('bambu-book-rd', JSON.stringify(bookRd)); } catch (e) { toast('No pude guardar la lectura en este navegador (sin espacio).'); } }
const BK_LEN = { 1: '120 a 180', 2: '180 a 260', 3: '280 a 380', 4: '400 a 550', 5: '550 a 750', 6: '700 a 900' };
async function makeLessonReading(key, btn) {
  const out = $('#rdOut'); out.innerHTML = `<div class="card">${SHIM}<p class="xs mute" style="margin-top:8px">Escribiendo una lectura nueva con las palabras de la lección. Puede tardar unos segundos.</p></div>`; if (btn) btn.disabled = true;
  const lv = +key[1], words = list('zh', key).filter(r => r && r[0] && r[5] !== 'p').map(r => r[0]), names = list('zh', key).filter(r => r && r[5] === 'p').map(r => r[0]);
  const gram = (lessonGrammar()[key] || []).map(p => p[3]);
  const prompt = `Escribe una lectura ORIGINAL en chino simplificado para practicar la lección ${+key.split('-')[1]} de ${(bookOf(key) || [, 'HSK'])[1]} (nivel HSK ${lv}). No copies ni adaptes los textos del libro de texto: inventa una historia o situación nueva y natural. Largo total: ${BK_LEN[lv] || '300 a 400'} caracteres, en 2 a 5 párrafos. Usa de forma natural la mayor cantidad posible de estas palabras de la lección: ${words.join('、')}.${names.length ? ' Puedes usar estos nombres: ' + names.join('、') + '.' : ''}${gram.length ? ' Practica estas estructuras: ' + gram.join('; ') + '.' : ''} Para lo demás usa solo vocabulario de HSK ${lv} o más fácil.
Responde SOLO con JSON válido, sin nada más, con esta forma:
{"title":"标题","paras":[[{"zh":"他们|去|学校|。","py":"tā men|qù|xué xiào|。","es":"Ellos van a la escuela."}]],"q":[["pregunta de comprensión en chino","respuesta breve en chino"]]}
Cada objeto es UNA oración. En "zh" separa las palabras con | (la puntuación es su propia palabra). En "py" pon el pinyin con tildes de cada palabra en el mismo orden, también separado con |, y dentro de cada palabra separa las sílabas con espacios. "es" es la traducción al español de esa oración. Pon 3 o 4 preguntas en "q".`;
  try {
    const j = parseJSONish(await ai([{ role: 'user', content: prompt }], 'Eres un autor de lecturas graduadas para estudiantes de chino. Escribes textos originales. Respondes solo con JSON válido.'));
    const toks = [], es = [];
    (j.paras || []).forEach((para, pi) => {
      if (pi) toks.push({ w: '\n', py: '', m: '' });
      (Array.isArray(para) ? para : [para]).forEach(s => {
        if (!s || !s.zh) return;
        const zw = String(s.zh).split('|').map(x => x.trim()).filter(Boolean), pw = String(s.py || '').split('|').map(x => x.trim());
        const ok = pw.length === zw.length;
        zw.forEach((w, i) => toks.push({ w, py: ok && isHan(w[0]) ? pw[i] : '', m: '' }));
        if (s.es) es.push(String(s.es));
      });
      if (pi < (j.paras.length - 1)) es.push('\n');
    });
    if (!toks.filter(t => isHan(t.w[0])).length) throw new Error('La IA no devolvió el texto. Prueba otra vez.');
    await loadDict(toks.map(t => t.w).join(''));
    const lw = new Map(list('zh', key).map(r => [r[0], r]));
    toks.forEach(t => { if (!isHan(t.w[0])) return; const r = lw.get(t.w), c = cedGet(t.w); if (!t.py) t.py = (r && r[1]) || (c && c[0][0]) || ''; t.m = (r && r[2]) || ''; if (!t.m && !bundledZh().get(t.w) && c) t.m = c[0][1].split(';').slice(0, 3).join(';'); });
    rd = { lang: 'zh', topic: 'lesson:' + key, title: String(j.title || ''), toks, es: es.join(' ').replace(/ ?\n ?/g, '\n\n'), q: Array.isArray(j.q) ? j.q : [], words, py: true };
    bookRdStore()[key] = rd; bookRdSave(); logAdd('a'); drawReading();
  } catch (e) { out.innerHTML = `<div class="card">⚠ ${esc(e.message)}</div>`; }
  finally { if (btn) btn.disabled = false; }
}
const BTYPE = { c: 'con caracteres ya vistos', x: 'fuera del temario HSK', p: 'nombre propio', s: 'vocabulario extra' };
async function rLibro() {
  const el = $('#v-libro');
  if (S.lang !== 'zh') { el.innerHTML = `<div class="head"><div class="sp"><div class="eyebrow">Inglés</div><h1>Libro HSK</h1></div></div><div class="card empty"><p class="mute">El libro HSK es de chino. Cambia a chino para verlo.</p><button class="btn pri" data-lang="zh">Ver el libro HSK</button></div>`; return; }
  if (!window.HSKBOOK) { try { await loadScript('hsk-book.js'); } catch (e) { el.innerHTML = '<div class="card empty"><p class="mute">No pude cargar el libro. Revisa tu conexión.</p></div>'; return; } }
  try { await loadScript('grammar-zh.js'); } catch (e) {}
  if (bkLes && list('zh', bkLes).length) return rLesson(el, bkLes);
  const books = BK().books, b = books.find(x => x[0] === bkSel) || books[0];
  const st = k => { const ws = lessonWords(k); return [ws.filter(w => card(w.id)).length, ws.length]; };
  const tot = b[2].reduce((a, k) => { const [g, n] = st(k); return [a[0] + g, a[1] + n]; }, [0, 0]);
  el.innerHTML = `<div class="head"><div class="sp"><div class="eyebrow">HSK Standard Course · palabras por lección</div><h1>Libro HSK</h1><p class="mute" style="margin:0">Estudia lección por lección junto a tu libro: las palabras nuevas, la gramática relacionada y una lectura original para practicar.</p></div></div>
  <div class="subtabs" role="group" aria-label="Libro">${books.map(x => `<button data-bk="${x[0]}" aria-pressed="${x[0] === b[0]}">${esc(x[1])}</button>`).join('')}</div>
  ${b[0] === '6' ? `<p class="small mute" style="margin:0 0 10px">No hay una lista pública de qué palabras trae cada lección del libro HSK 6, así que aquí están las ${tot[1]} palabras de HSK 6 repartidas en ${b[2].length} lecciones, en el orden de Bambú.</p>` : ''}
  <div class="row small mute" style="margin:0 0 6px"><span class="sp">${tot[0]} de ${tot[1]} palabras en tu repaso</span></div><div class="meter jade" style="margin:0 0 16px"><i style="width:${(100 * tot[0] / Math.max(1, tot[1])).toFixed(1)}%"></i></div>
  <div class="glist">${b[2].map(k => { const [g, n] = st(k), ws = list('zh', k).filter(r => r[5] !== 'p').slice(0, 5).map(r => r[0]).join('、'), gn = (lessonGrammar()[k] || []).length, cur = S.tracks.zh.level === k; return `<button class="gitem ${g === n ? 'done' : ''}" data-les="${k}"><span class="gn">${g === n ? ic('check') : +k.split('-')[1]}</span><span class="sp"><b>Lección ${+k.split('-')[1]}${cur ? ' · estudiando' : ''}</b><span class="gpat hz">${esc(ws)}…</span><span class="xs mute" style="display:block">${g} de ${n} palabras${gn ? ` · ${gn} ${gn === 1 ? 'punto' : 'puntos'} de gramática` : ''}</span></span>${ic('chev', 'opacity:.5')}</button>`; }).join('')}</div>`;
  el.onclick = e => {
    const x = e.target.closest('[data-bk]'); if (x) { bkSel = x.dataset.bk; rLibro(); return; }
    const l = e.target.closest('[data-les]'); if (l) { bkLes = l.dataset.les; rLibro(); scrollTo(0, 0); }
  };
}
function rLesson(el, key) {
  const ws = lessonWords(key), got = ws.filter(w => card(w.id)).length, gram = lessonGrammar()[key] || [], cur = S.tracks.zh.level === key, nx = nextLesson(key);
  const rows = ws.map((w, i) => { const r = w.bk; return `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line, rgba(127,127,127,.18));gap:10px;align-items:center"><button class="icon" data-say="${i}" aria-label="Escuchar" style="width:36px;height:36px">${ic('vol')}</button><span class="hz" style="font-size:22px;min-width:3.2em">${esc(w.h)}</span><span class="sp"><span>${pyHTML(w.py || r[1])}</span><span class="small" style="display:block">${esc(r[2] || w.m)}${r[6] ? ` <span class="xs mute">${esc(r[6])}</span>` : ''}</span>${BTYPE[r[5]] ? `<span class="xs mute">${BTYPE[r[5]]}</span>` : ''}</span>${card(w.id) ? `<span class="tag jade">${ic('check', 'width:14px;height:14px')} En repaso</span>` : '<span class="tag">Nueva</span>'}</div>`; }).join('');
  el.innerHTML = `<div class="head"><button class="icon" id="bkUp" aria-label="Volver a las lecciones">${ic('back')}</button><div class="sp"><div class="eyebrow">${esc((bookOf(key) || [, 'HSK'])[1])}</div><h1>Lección ${+key.split('-')[1]}</h1></div></div>
  <div class="card"><div class="row small mute"><span class="sp">${got} de ${ws.length} palabras en tu repaso</span></div><div class="meter jade" style="margin:6px 0 12px"><i style="width:${(100 * got / Math.max(1, ws.length)).toFixed(1)}%"></i></div>
  <div class="row" style="flex-wrap:wrap"><button class="btn pri" id="bkStudy">${ic('book')}${cur ? 'Seguir en Aprender' : got === ws.length ? 'Repasar en Aprender' : 'Estudiar en Aprender'}</button>${nx ? `<button class="btn" id="bkNx">Lección siguiente</button>` : ''}</div>
  <p class="xs mute" style="margin:8px 0 0">En Aprender las escribes de memoria, igual que tus palabras del día. Las que ya estaban en tu repaso no se repiten.</p></div>
  ${gram.length ? `<div class="eyebrow" style="margin-top:18px">Gramática relacionada</div><div class="glist">${gram.map(p => `<button class="gitem ${gDone(p[0]) ? 'done' : ''}" data-gp="${p[0]}"><span class="gn">${gDone(p[0]) ? ic('check') : 'HSK ' + p[1]}</span><span class="sp"><b>${esc(p[2])}</b><span class="gpat hz">${esc(p[3])}</span></span>${ic('chev', 'opacity:.5')}</button>`).join('')}</div>` : ''}
  <div class="eyebrow" style="margin-top:18px">Lectura de la lección</div>
  <div class="card"><p class="small mute" style="margin:0 0 10px">Un texto nuevo y largo, escrito para ti con las palabras y la gramática de esta lección (no es el texto del libro). Toca cualquier palabra para ver su pinyin y significado.</p><button class="btn pri" id="bkRd">${ic('spark')}${bookRdStore()[key] ? 'Escribir otra lectura' : 'Crear la lectura'}</button></div>
  <div id="rdOut"></div>
  <div class="eyebrow" style="margin-top:18px">Palabras de la lección (${ws.length})</div>
  <div class="card">${rows}</div>`;
  el.onclick = e => {
    const s = e.target.closest('[data-say]'); if (s) { speak(ws[+s.dataset.say].h, 'zh'); return; }
    const g = e.target.closest('[data-gp]'); if (g) { gSel = g.dataset.gp; gQ = null; go('gramatica'); return; }
  };
  $('#bkUp').onclick = () => { bkLes = null; rLibro(); };
  $('#bkStudy').onclick = () => studyLesson(key);
  const n = $('#bkNx'); if (n) n.onclick = () => { bkLes = nx; bkSel = (bookOf(nx) || [])[0] || bkSel; rLibro(); scrollTo(0, 0); };
  $('#bkRd').onclick = e => makeLessonReading(key, e.currentTarget);
  const saved = bookRdStore()[key]; if (saved) { rd = saved; drawReading(); }
}

/* ===== GRAMÁTICA (HSK 1-6) ===== */
let gLv = 1, gSel = null, gQ = null;
const gDone = id => !!(S.gram && S.gram[id] && S.gram[id].ok);
async function gramExamples(p) {
  const re = new RegExp(p[5]), lv0 = p[1], order = [lv0];
  for (let k = lv0 - 1; k >= 1; k--) order.push(k); for (let k = lv0 + 1; k <= 7; k++) order.push(k);
  const out = [], seen = new Set();
  const take = (l, max) => {
    const rows = ((window.EXS || {})[l] || []).filter(r => !seen.has(r[0]) && re.test(r[0]) && r[0].length >= 5 && r[0].length <= max && r[5] && r[5].length >= 3);
    rows.sort((a, b) => Math.abs(a[0].length - 11) - Math.abs(b[0].length - 11));
    for (const r of rows) { if (out.length >= 10) break; seen.add(r[0]); out.push({ lv: l, zh: r[0], py: r[1], en: r[2], a: r[4], toks: r[5] }); }
  };
  for (const max of [24, 40]) {
    for (const l of order) {
      if (out.length >= 6) break;
      try { await loadScript('ex-' + l + '.js'); } catch (e) { continue; }
      take(l, max);
    }
    if (out.length >= 6) break;
  }
  const own = ((window.GRAM_EX || {})[p[0]] || []);
  for (const x of own) if (out.length < 6 && !seen.has(x[0])) out.push({ lv: lv0, zh: x[0], py: x[1], en: x[2], a: null, toks: x[3].split(' ').map(w => [w, '', '']) });
  return out;
}
function gramKeyIn(s, p) { const m = s.match(new RegExp(p[5])); if (!m) return null; const k = m[1] || (s.includes(p[6]) ? p[6] : m[0]); return s.includes(k) ? k : null; }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
async function rGram() {
  const el = $('#v-gramatica');
  if (S.lang !== 'zh') { el.innerHTML = `<div class="head"><div class="sp"><div class="eyebrow">Inglés</div><h1>Gramática</h1></div></div><div class="card empty"><p class="mute">Por ahora las lecciones de gramática son de chino, HSK 1 a 6.</p><button class="btn pri" data-lang="zh">Ver la gramática de chino</button></div>`; return; }
  try { await loadScript('grammar-zh.js'); } catch (e) { el.innerHTML = '<div class="card empty"><p class="mute">No pude cargar las lecciones. Revisa tu conexión.</p></div>'; return; }
  const G = window.GRAM || []; S.gram = S.gram || {};
  if (gSel) return rGramPoint(el, G.find(p => p[0] === gSel));
  const lvls = [1, 2, 3, 4, 5, 6], cnt = l => G.filter(p => p[1] === l), doneN = l => cnt(l).filter(p => gDone(p[0])).length;
  const all = G.length, allDone = G.filter(p => gDone(p[0])).length;
  el.innerHTML = `<div class="head"><div class="sp"><div class="eyebrow">Chino · ${allDone} de ${all} lecciones</div><h1>Gramática</h1><p class="mute" style="margin:0">Cada lección tiene la estructura, ejemplos reales con audio y ejercicios para ordenar y completar.</p></div></div>
  <div class="subtabs" role="group" aria-label="Nivel">${lvls.map(l => `<button data-gl="${l}" aria-pressed="${l === gLv}">HSK ${l} <span class="tag" style="padding:1px 8px">${doneN(l)}/${cnt(l).length}</span></button>`).join('')}</div>
  <div class="meter" style="margin:0 0 16px"><i style="width:${Math.round(100 * doneN(gLv) / Math.max(1, cnt(gLv).length))}%"></i></div>
  <div class="glist">${cnt(gLv).map((p, i) => `<button class="gitem ${gDone(p[0]) ? 'done' : ''}" data-gp="${p[0]}"><span class="gn">${gDone(p[0]) ? ic('check') : i + 1}</span><span class="sp"><b>${esc(p[2])}</b><span class="gpat hz">${esc(p[3])}</span></span>${ic('chev', 'opacity:.5')}</button>`).join('')}</div>`;
  el.onclick = e => {
    const l = e.target.closest('[data-gl]'); if (l) { gLv = +l.dataset.gl; rGram(); return; }
    const b = e.target.closest('[data-gp]'); if (b) { gSel = b.dataset.gp; gQ = null; rGram(); scrollTo(0, 0); }
  };
}
async function rGramPoint(el, p) {
  if (!p) { gSel = null; return rGram(); }
  const G = window.GRAM, idx = G.indexOf(p), nxt = G[idx + 1];
  el.innerHTML = `<div class="head"><button class="btn sm ghost" id="gback">${ic('back')}HSK ${p[1]}</button></div><div class="card"><p class="mute">Cargando ejemplos…</p></div>`;
  const xs = await gramExamples(p);
  if (gSel !== p[0]) return;
  const ex = xs.slice(0, 4);
  if (!gQ || gQ.id !== p[0]) {
    const base = shuffle(xs), pool = Array.from({ length: Math.min(4, base.length * 2) }, (_, k) => base[k % base.length]), keys = [...new Set(G.filter(q => q[1] <= Math.max(2, p[1])).map(q => q[6]))];
    gQ = { id: p[0], i: 0, ok: 0, items: pool.map((x, k) => {
      const key = gramKeyIn(x.zh, p);
      if ((base.length >= 4 ? k % 2 === 0 : k < base.length) && key) { const opts = shuffle([key, ...shuffle(keys.filter(o => o !== key && !x.zh.includes(o))).slice(0, 3)]); return { t: 'cloze', x, key, opts }; }
      const toks = x.toks.map(t => t[0]).filter(t => isHan(t[0]) || /\w/.test(t));
      return { t: 'order', x, toks, mix: shuffle(toks.map((w, i) => ({ w, i }))), pick: [] };
    }) };
  }
  const exHTML = ex.map((x, i) => `<div class="exs"><div class="ctx hz rbs" style="margin:8px 0 2px">${rubyHTML(x.zh, x.py, gramKeyIn(x.zh, p) || '') || esc(x.zh)}</div><div class="row" style="gap:8px;align-items:center"><button class="icon" data-gpl="${i}" aria-label="Escuchar" style="width:36px;height:36px">${ic('vol')}</button><span class="small mute sp">${esc(x.en)}</span></div></div>`).join('') || '<p class="mute small">No encontré ejemplos para este punto todavía.</p>';
  el.innerHTML = `<div class="head"><button class="btn sm ghost" id="gback">${ic('back')}HSK ${p[1]}</button><span class="sp"></span>${gDone(p[0]) ? `<span class="tag jade">${ic('check', 'width:14px;height:14px')} Completada</span>` : ''}</div>
  <div class="detail" style="margin-top:0">
    <div class="stack">
      <div class="card"><div class="eyebrow">HSK ${p[1]} · Lección ${G.filter(q => q[1] === p[1]).indexOf(p) + 1}</div><h1 style="font-size:clamp(24px,3vw,32px);margin-top:6px">${esc(p[2])}</h1>
        <div class="gform hz">${esc(p[3])}</div><p style="margin:12px 0 0">${esc(p[4])}</p>
        <div class="row" style="margin-top:12px"><button class="btn sm" id="gai" ${aiReady() ? '' : 'disabled title="Pon una clave de IA en Ajustes"'}>${ic('spark')}Explícamelo más</button></div><div class="ai" id="gaiout"></div></div>
      <div class="card"><h2>Ejemplos</h2>${exHTML}</div>
    </div>
    <div class="card" id="gquiz"></div>
  </div>
  ${nxt && nxt[1] === p[1] ? `<div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn" id="gnext">Siguiente: ${esc(nxt[2])}${ic('chev')}</button></div>` : ''}`;
  $('#gback').onclick = () => { gSel = null; gQ = null; rGram(); };
  const gn = $('#gnext'); if (gn) gn.onclick = () => { gSel = nxt[0]; gQ = null; rGram(); scrollTo(0, 0); };
  $$('[data-gpl]').forEach(b => b.onclick = () => { const x = ex[+b.dataset.gpl]; playEx(x.a, x.zh); });
  $('#gai').onclick = e => aiInto($('#gaiout'), [{ role: 'user', content: `Explícame en español, para un hispanohablante de nivel HSK ${p[1]}, el punto de gramática china "${p[2]}" (${p[3]}). Incluye: cuándo se usa, el error más común de los hispanohablantes, y 3 ejemplos nuevos con caracteres, pinyin y traducción. Sé breve y claro.` }], e.currentTarget);
  gramQuiz(p);
}
function gramQuiz(p) {
  const box = $('#gquiz'); if (!box) return; const q = gQ;
  if (!q.items.length) { box.innerHTML = '<h2>Práctica</h2><p class="mute small">Aún no hay ejercicios para este punto.</p>'; return; }
  if (q.i >= q.items.length) {
    const pass = q.ok >= Math.ceil(q.items.length * 0.75);
    if (pass && !gDone(p[0])) { S.gram[p[0]] = { ok: 1, t: Date.now() }; logAdd('g'); save(); confetti(); }
    box.innerHTML = `<h2>Práctica</h2><div class="empty" style="padding:20px 8px"><div class="score" style="color:${pass ? 'var(--jade)' : 'var(--bad)'}">${q.ok}/${q.items.length}</div><p>${pass ? '¡Lección completada!' : 'Casi. Repasa los ejemplos y vuelve a intentarlo.'}</p><button class="btn ${pass ? '' : 'pri'}" id="gagain">Practicar otra vez</button></div>`;
    $('#gagain').onclick = () => { gQ = null; rGram(); };
    return;
  }
  const it = q.items[q.i], head = `<div class="row"><h2 class="sp" style="margin:0">Práctica</h2><span class="tag">${q.i + 1} de ${q.items.length}</span></div><div class="meter" style="margin:10px 0 14px"><i style="width:${100 * q.i / q.items.length}%"></i></div>`;
  const next = ok => { if (ok) q.ok++; q.i++; setTimeout(() => gramQuiz(p), ok ? 700 : 1600); };
  if (it.t === 'cloze') {
    const gap = it.x.zh.replace(it.key, '＿'.repeat([...it.key].length));
    box.innerHTML = head + `<p class="small mute">Completa la frase.</p><div class="ctx hz" style="font-size:22px;text-align:center">${esc(gap)}</div><p class="small mute" style="text-align:center">${esc(it.x.en)}</p><div class="opts" style="margin:12px auto 0">${it.opts.map(o => `<button class="hz" data-o="${esc(o)}" style="font-size:24px">${esc(o)}</button>`).join('')}</div><div id="gfb" class="small" style="margin-top:10px;text-align:center"></div>`;
    box.onclick = e => { const b = e.target.closest('[data-o]'); if (!b || box.dataset.lock === '1') return; box.dataset.lock = '1'; const ok = b.dataset.o === it.key; b.classList.add(ok ? 'ok' : 'bad'); if (!ok) $$('#gquiz [data-o]').find(x => x.dataset.o === it.key).classList.add('ok'); $('#gfb').innerHTML = (ok ? '¡Bien! ' : 'Era <b class="hz">' + esc(it.key) + '</b>. ') + '<span class="hz">' + esc(it.x.zh) + '</span>'; playEx(it.x.a, it.x.zh); setTimeout(() => { box.dataset.lock = ''; }, 1500); next(ok); };
  } else {
    const draw = () => {
      box.innerHTML = head + `<p class="small mute">Ordena las palabras para formar la frase.</p><p class="small" style="text-align:center;margin:0 0 8px">${esc(it.x.en)}</p><div class="gans hz">${it.pick.map(k => `<button class="gtok on" data-u="${k}">${esc(it.mix[k].w)}</button>`).join('') || '<span class="mute small">Toca las palabras en orden</span>'}</div><div class="gbank hz">${it.mix.map((m, k) => `<button class="gtok" data-k="${k}" ${it.pick.includes(k) ? 'disabled' : ''}>${esc(m.w)}</button>`).join('')}</div><div class="row" style="margin-top:12px;justify-content:center"><button class="btn sm ghost" id="gclr">Borrar</button><button class="btn pri" id="gchk" ${it.pick.length === it.mix.length ? '' : 'disabled'}>Comprobar</button></div><div id="gfb" class="small" style="margin-top:10px;text-align:center"></div>`;
      $('#gclr').onclick = () => { it.pick = []; draw(); };
      $('#gchk').onclick = () => {
        it.checked = true; const got = it.pick.map(k => it.mix[k].w).join(''), ok = got === it.toks.join('');
        $('#gchk').disabled = true; $('#gfb').innerHTML = (ok ? '<b style="color:var(--jade)">¡Correcto!</b> ' : '<b style="color:var(--bad)">Así va:</b> ') + `<span class="hz">${rubyHTML(it.x.zh, it.x.py) || esc(it.x.zh)}</span>`;
        playEx(it.x.a, it.x.zh); next(ok);
      };
    };
    box.onclick = e => { const k = e.target.closest('[data-k]'), u = e.target.closest('[data-u]'); if (k && !k.disabled) { it.pick.push(+k.dataset.k); draw(); } else if (u && !it.checked) { it.pick = it.pick.filter(x => x !== +u.dataset.u); draw(); } };
    draw();
  }
}

/* ===== AJUSTES ===== */
const setShown = () => $('#dlg').open && !!$('#ssave');
function openSettings(focus) {
  const z = S.tracks.zh, e = S.tracks.en, a = S.ai;
  const lvOpts = (l, cur) => (isBookLv(cur) ? `<option value="${cur}" selected>${esc(levelName(l, cur))}</option>` : '') + LEVELS[l].map(([k, n]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(n)}</option>`).join('');
  $('#dlgin').innerHTML = `<div class="row"><h2 class="sp">${S.setup ? 'Ajustes' : 'Bienvenido a Bambú'}</h2><button class="icon" id="sx" aria-label="Cerrar">${ic('x')}</button></div>
  ${S.setup ? '' : '<p class="mute">Elige tu nivel y cuántas palabras nuevas quieres al día. Puedes cambiarlo cuando quieras.</p>'}
  <h3 style="margin-top:12px">Chino</h3>
  <div class="grid2"><div><label for="szl">Nivel</label><select id="szl">${lvOpts('zh', z.level)}</select></div><div><label for="szp">Palabras nuevas por día</label><select id="szp">${[5, 8, 10, 12, 15, 20, 30, 50, 70].map(n => `<option ${n === z.per ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
  <div class="grid2"><div><label for="szd">Día actual</label><input type="number" id="szd" min="1" value="${z.day}"></div><div><label for="sze">Examen meta</label><select id="sze">${['HSK 1','HSK 2','HSK 3','HSK 4','HSK 5','HSK 6','HSK 7-9'].map(x => `<option ${x === S.exam.zh ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>
  <h3 style="margin-top:16px">Inglés</h3>
  <div class="grid2"><div><label for="sel">Nivel</label><select id="sel">${lvOpts('en', e.level)}</select></div><div><label for="sep">Palabras nuevas por día</label><select id="sep">${[5, 8, 10, 12, 15, 20].map(n => `<option ${n === e.per ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
  <div class="grid2"><div><label for="sed">Día actual</label><input type="number" id="sed" min="1" value="${e.day}"></div><div><label for="see">Examen meta</label><select id="see">${['TOEFL iBT','IELTS Academic','Ninguno'].map(x => `<option ${x === S.exam.en ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>
  <p class="small mute">Al cambiar las palabras por día, el “Día” se reparte de nuevo sobre la misma lista.</p>
  <h3 style="margin-top:16px" id="sia">IA gratis</h3>
  <label for="sap">Proveedor</label><select id="sap"><option value="groq" ${a.provider === 'groq' ? 'selected' : ''}>Groq (gratis con clave, muy rápido)</option><option value="gemini" ${a.provider === 'gemini' ? 'selected' : ''}>Google Gemini (gratis con clave)</option><option value="ollama" ${a.provider === 'ollama' ? 'selected' : ''}>Ollama (local en tu PC, sin internet)</option></select>
  <div id="sapf"></div>
  <div class="row" style="margin-top:8px"><button class="btn" id="stest">Probar conexión</button><span class="small" id="stestr"></span></div>
  <p class="small mute">Tu clave se guarda solo en este navegador y se envía solo al proveedor que elijas.</p>
  <h3 style="margin-top:16px">Apariencia y voz</h3>
  <label for="sth">Tema</label><select id="sth"><option value="auto" ${S.theme === 'auto' ? 'selected' : ''}>Automático (según tu sistema)</option><option value="light" ${S.theme === 'light' ? 'selected' : ''}>Claro</option><option value="dark" ${S.theme === 'dark' ? 'selected' : ''}>Oscuro</option></select>
  <h3 style="margin-top:16px" id="svz">Voz natural y corrección</h3>
  <label for="sveng">Voz para palabras y frases</label><select id="sveng"><option value="auto" ${(S.voice.engine || 'auto') === 'auto' ? 'selected' : ''}>Natural: grabaciones de nativos, y Gemini si pones tu clave</option><option value="gemini" ${S.voice.engine === 'gemini' ? 'selected' : ''}>Siempre Gemini (necesita clave)</option><option value="device" ${S.voice.engine === 'device' ? 'selected' : ''}>Solo la voz del dispositivo</option></select>
  <div class="grid2"><div><label for="svzh">Voz del dispositivo, chino</label><select id="svzh"><option value="">La mejor disponible</option>${langVoices('zh').map(v => `<option ${v.name === S.voice.zhV ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div><div><label for="sven">Voz del dispositivo, inglés</label><select id="sven"><option value="">La mejor disponible</option>${langVoices('en').map(v => `<option ${v.name === S.voice.enV ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div></div>
  <div class="grid2"><div><label for="sgk">Clave de Gemini (voz y corrección)</label><input type="password" id="sgk" value="${esc(a.geminiKey)}" placeholder="AIza…" autocomplete="off"></div><div><label for="sgv">Voz de Gemini</label><select id="sgv">${['Kore','Puck','Aoede','Charon','Leda','Zephyr','Fenrir','Orus'].map(v => `<option ${v === (S.voice.gVoice || 'Kore') ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>
  <div class="row" style="margin-top:8px"><button class="btn sm" id="svtz">${ic('vol')}Probar chino</button><button class="btn sm" id="svte">${ic('vol')}Probar inglés</button></div>
  <p class="small mute">Sin clave: las palabras chinas suenan con grabaciones de hablantes nativos (unas 8.500), las inglesas con grabaciones del diccionario, y el resto con la mejor voz de tu dispositivo. Con la clave gratis de Gemini (aistudio.google.com) las frases suenan con voz de IA natural y Pronunciar te corrige cada sílaba y tono. Con la de Groq, Pronunciar transcribe lo que dijiste.</p>
  <label for="srate">Velocidad de lectura: <span id="sratev">${S.voice.rate}</span></label><input type="range" id="srate" min="0.6" max="1.2" step="0.05" value="${S.voice.rate}" style="width:100%">
  <h3 style="margin-top:16px">Práctica</h3>
  <label style="display:flex;gap:10px;align-items:flex-start;font-weight:600"><input type="checkbox" id="src" ${recallOn() ? 'checked' : ''} style="width:auto;margin-top:3px"> Escribir la palabra y su significado de memoria antes de pasarla</label>
  ${/Android/i.test(navigator.userAgent) ? `<label style="display:flex;gap:10px;align-items:flex-start;font-weight:600;margin-top:10px"><input type="checkbox" id="sduck" ${S.voice.duck !== false ? 'checked' : ''} style="width:auto;margin-top:3px"> Bajar la música de otras apps mientras Bambú habla</label>` : ''}
  <p class="small mute">En Aprender y en Repasar escribes la palabra (caracteres o pinyin con tonos; en inglés, la palabra) y luego qué significa. Si fallas, cuenta como “Otra vez”.</p>
  <h3 style="margin-top:16px">Mis palabras</h3>
  <label for="smy">Palabras de tu lista por día</label><select id="smy">${[0, 3, 5, 8, 10, 15, 20].map(n => `<option value="${n}" ${n === myPerDay() ? 'selected' : ''}>${n ? n + ' por idioma' : 'Ninguna'}</option>`).join('')}</select>
  <p class="small mute">Te llegan en Aprender cuando terminas las nuevas del día del HSK o del inglés. Las que guardas desde una frase entran al repaso al momento.</p>
  <div class="row"><button class="btn sm" data-act="add">${ic('plus')}Agregar desde una frase</button><button class="btn sm" id="simp">${ic('dl')}Importar lista</button><button class="btn sm" data-go="mias">Ver mis palabras</button></div>
  <h3 style="margin-top:16px" id="ssync">Sincronizar celu y compu</h3>
  <div id="syncBox"></div>
  <h3 style="margin-top:16px">Respaldo</h3>
  <div class="row"><button class="btn sm" id="scopy">Copiar mi progreso</button><button class="btn sm" id="spaste">Restaurar desde texto</button><button class="btn sm" id="sanki">${ic('dl')}Exportar a Anki</button></div>
  <textarea id="sbk" placeholder="Pega aquí un respaldo para restaurarlo" style="margin-top:8px;min-height:60px"></textarea>
  <details class="about" style="margin-top:16px"><summary>Acerca de Bambú y créditos</summary><p class="xs mute" style="margin-top:8px">Tu progreso y tus claves se guardan solo en este navegador. Listas: tus planes de estudio de chino (HSK 3.0) e inglés, y NAWL (CC BY-SA 4.0, Browne, Culligan y Phillips). Diccionario: CC-CEDICT (CC BY-SA 4.0, MDBG). Trazos: Make Me a Hanzi y hanzi-writer (Arphic Public License, LGPL y MIT). Ejemplos HSK con audio: hsk-sentences-audio (CC BY-SA 4.0). Grabaciones de palabras chinas: Audio-CMN (CC BY-SA 4.0, Yue Tan, Chen Wang, Hugo Lopez). Audio de palabras inglesas: Free Dictionary API.</p></details>
  <div class="row" style="margin-top:18px"><button class="btn pri" id="ssave">Guardar</button></div>
  <p style="font-size:12px;margin-top:10px;text-align:center;color:var(--mute)">Versión 45</p>`;
  const pf = () => { const p = $('#sap').value; $('#sapf').innerHTML = p === 'groq' ? `<label for="sk">Clave de Groq</label><input type="password" id="sk" value="${esc(a.groqKey)}" placeholder="gsk_…" autocomplete="off"><label for="sm">Modelo</label><input type="text" id="sm" list="smlist" value="${esc(a.groqModel)}"><datalist id="smlist">${GROQ_PREF.map(m => `<option value="${m}">`).join('')}</datalist><p class="small mute">Crea tu clave gratis en console.groq.com → API Keys. Si un modelo deja de existir, Bambú elige solo otro de tu cuenta.</p>`
    : p === 'gemini' ? `<label for="sk">Clave de Gemini</label><input type="password" id="sk" value="${esc(a.geminiKey)}" placeholder="AIza…" autocomplete="off"><label for="sm">Modelo</label><input type="text" id="sm" value="${esc(a.geminiModel)}"><p class="small mute">Crea tu clave gratis en aistudio.google.com → Get API key.</p>`
    : `<label for="sk">Dirección de Ollama</label><input type="text" id="sk" value="${esc(a.ollamaUrl)}"><label for="sm">Modelo</label><input type="text" id="sm" value="${esc(a.ollamaModel)}"><p class="small mute">Instala Ollama, ejecuta <span class="kbd">ollama pull qwen2.5:7b</span> y permite el navegador con <span class="kbd">OLLAMA_ORIGINS=*</span> (ver README). Solo funciona en tu propia computadora.</p>`; };
  pf(); $('#sap').onchange = () => { pf(); keep(); };
  /* Las claves se guardan al escribirlas, aunque cierres sin tocar Guardar */
  const keep = () => { try { collect(); collectV(); save(); } catch (er) {} };
  $('#dlgin').addEventListener('input', ev => { if (ev.target && ['sk', 'sm', 'sgk'].includes(ev.target.id)) keep(); });
  $('#src').onchange = ev => { S.recall = ev.target.checked; if (rv) rv.cur = null; save(); };
  const sdk = $('#sduck'); if (sdk) sdk.onchange = ev => { S.voice.duck = ev.target.checked; if (!ev.target.checked) duckOff(0); save(); };
  $('#srate').oninput = ev => $('#sratev').textContent = ev.target.value;
  const gk0 = a.geminiKey;
  const collectV = () => { S.voice.engine = $('#sveng').value; S.voice.zhV = $('#svzh').value; S.voice.enV = $('#sven').value; S.voice.gVoice = $('#sgv').value; const g = $('#sgk').value.trim(); if (g !== gk0) S.ai.geminiKey = g; ttsWarned = false; };
  $('#svtz').onclick = () => { collectV(); speak('你好，我们一起学中文吧。', 'zh'); };
  $('#svte').onclick = () => { collectV(); speak('Nice to meet you. Let\'s practice together.', 'en'); };
  const collect = () => {
    const p = $('#sap').value; S.ai.provider = p;
    if (p === 'groq') { S.ai.groqKey = $('#sk').value.trim(); S.ai.groqModel = $('#sm').value.trim() || DEF.ai.groqModel; if (GROQ_OLD.test(S.ai.groqModel)) S.ai.groqModel = GROQ_DEF; }
    else if (p === 'gemini') { S.ai.geminiKey = $('#sk').value.trim(); S.ai.geminiModel = $('#sm').value.trim() || DEF.ai.geminiModel; }
    else { S.ai.ollamaUrl = $('#sk').value.trim() || DEF.ai.ollamaUrl; S.ai.ollamaModel = $('#sm').value.trim() || DEF.ai.ollamaModel; }
  };
  $('#stest').onclick = async () => { collect(); $('#stestr').textContent = 'Probando…'; try { const t = await ai([{ role: 'user', content: 'Responde solo: 你好, OK' }], 'Eres un asistente.'); $('#stestr').textContent = '✓ Funciona: ' + t.slice(0, 40); } catch (er) { $('#stestr').textContent = '⚠ ' + er.message; } };
  $('#scopy').onclick = async () => { const s = Object.assign({}, S, { ai: Object.assign({}, S.ai, { groqKey: '', geminiKey: '' }) }); try { await navigator.clipboard.writeText(JSON.stringify(s)); toast('Progreso copiado (sin tus claves). Guárdalo en una nota.'); } catch (er) { $('#sbk').value = JSON.stringify(s); toast('Cópialo desde el cuadro de abajo.'); } };
  $('#spaste').onclick = () => { try { const j = JSON.parse($('#sbk').value); if (!j.srs) throw 0; const keep = S.ai; S = Object.assign(structuredClone(DEF), j); for (const k of ['tracks','ai','voice','exam','custom','tones','best','mn','mean']) S[k] = Object.assign(structuredClone(DEF[k]), S[k] || {}); S.ai = Object.assign({}, S.ai, { groqKey: keep.groqKey, geminiKey: keep.geminiKey }); save(); toast('Progreso restaurado.'); $('#dlg').close(); render(); } catch (er) { toast('Ese texto no es un respaldo válido.'); } };
  $('#sanki').onclick = () => exportAnki();
  $('#simp').onclick = () => openImport();
  const close = () => { $('#dlg').close(); };
  $('#sx').onclick = close;
  $('#ssave').onclick = () => {
    collect(); collectV();
    let zp = +$('#szp').value; const ep = +$('#sep').value;
    { const nl = $('#szl').value; if (nl !== S.tracks.zh.level && zp === S.tracks.zh.per) { if (S.tracks.zh.level === '1-3' && zp > 20) zp = 15; else if (nl === '1-3' && zp <= 20) zp = 70; } }
    const reDay = (t, np) => { if (np !== t.per) { const first = (t.day - 1) * t.per; t.day = Math.floor(first / np) + 1; t.per = np; } };
    if ($('#szl').value !== S.tracks.zh.level) { S.tracks.zh.level = $('#szl').value; S.tracks.zh.day = 1; } else S.tracks.zh.day = Math.max(1, +$('#szd').value || 1);
    if ($('#sel').value !== S.tracks.en.level) { S.tracks.en.level = $('#sel').value; S.tracks.en.day = 1; } else S.tracks.en.day = Math.max(1, +$('#sed').value || 1);
    reDay(S.tracks.zh, zp); reDay(S.tracks.en, ep);
    S.exam.zh = $('#sze').value; S.exam.en = $('#see').value; S.myPer = +$('#smy').value; S.voice.rate = +$('#srate').value; if (S.theme !== $('#sth').value) { S.theme = $('#sth').value; S.themeT = Date.now(); } applyTheme(); exTab = null;
    S.setup = true; save(); close(); toast('Guardado.'); render();
  };
  drawSync();
  if (!$('#dlg').open) $('#dlg').showModal();
  if (focus === 'ia') setTimeout(() => $('#sia').scrollIntoView(), 50);
  if (focus === 'sync') setTimeout(() => $('#ssync').scrollIntoView(), 50);
}

/* ===== Sincronía opcional cuando la página corre dentro de Claude ===== */
let db = null, uid = null;
async function cloudSave() { fbSoon(); if (!db || !uid) return; try { const s = Object.assign({}, S, { ai: Object.assign({}, S.ai, { groqKey: '', geminiKey: '' }) }); await db.doc('data/users/' + uid + '/ritmo').set({ json: JSON.stringify(s), t: S.t }); } catch (e) {} }
(async () => {
  if (!window.claude || !claude.use) return;
  try { dict = await claude.use('dictation'); } catch (e) {}
  try {
    db = await claude.use('db'); const user = await claude.use('user'); if (!db || !user) return; uid = await user.id();
    const snap = await db.doc('data/users/' + uid + '/ritmo').get();
    if (snap.exists) { const d = snap.data(); if (d && d.t > (S.t || 0)) { const keep = S.ai; S = Object.assign(structuredClone(DEF), JSON.parse(d.json)); for (const k of ['tracks','ai','voice','exam','custom','tones','best','mn','mean']) S[k] = Object.assign(structuredClone(DEF[k]), S[k] || {}); S.ai = Object.assign({}, S.ai, { groqKey: keep.groqKey, geminiKey: keep.geminiKey }); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} render(); } }
  } catch (e) {}
})();

/* ===== Sincronizar celu y compu con tu cuenta de Google (Firebase) ===== */
let fbRedraw = false, fbUser = null, fbBusy = false, fbAgain = false, fbLast = 0, fbErr = '', fbT = null, fbReady = false;
const fbCfg = () => (!inClaude() && window.BAMBU_FB && window.BAMBU_FB.apiKey && window.BAMBU_FB.projectId) ? window.BAMBU_FB : null;
const FS_URL = () => 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(fbCfg().projectId) + '/databases/(default)/documents/users/';
function adoptState(j) {
  S = Object.assign(structuredClone(DEF), j);
  for (const k of ['tracks','ai','voice','exam','custom','tones','best','mn','mean']) S[k] = Object.assign(structuredClone(DEF[k]), S[k] || {});
  S.tracks.zh = Object.assign({}, DEF.tracks.zh, S.tracks.zh); S.tracks.en = Object.assign({}, DEF.tracks.en, S.tracks.en);
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  try { applyTheme(); } catch (e) {}
}
/* Une dos copias: manda la más reciente y la otra solo agrega lo que le falta */
function mergeState(a, b) {
  const out = JSON.parse(JSON.stringify(a)); b = b || {};
  out.srs = out.srs || {}; out.custom = out.custom || { zh: [], en: [] }; out.log = out.log || {};
  for (const L of ['zh', 'en']) { const A = out.custom[L] = out.custom[L] || [], B = (b.custom || {})[L] || []; for (let i = A.length; i < B.length; i++) A.push(B[i]); }
  const blank = k => { const p = k.split('|'); if (p[1] !== 'mia') return false; const r = (out.custom[p[0]] || [])[+p[2]]; return !r || !r[0]; };
  for (const k in (b.srs || {})) if (!out.srs[k] && !blank(k)) out.srs[k] = b.srs[k];
  for (const d in (b.log || {})) { const o = out.log[d] = out.log[d] || {}; for (const k in b.log[d]) if (typeof b.log[d][k] === 'number') o[k] = Math.max(o[k] || 0, b.log[d][k]); }
  for (const f of ['mn', 'notes', 'mean', 'gram', 'tones', 'best']) if (b[f]) { out[f] = out[f] || {}; for (const k in b[f]) if (out[f][k] === undefined || out[f][k] === '') out[f][k] = b[f][k]; }
  if (b.ai) { out.ai = out.ai || {}; for (const k of ['groqKey', 'geminiKey']) if (!out.ai[k] && b.ai[k]) out.ai[k] = b.ai[k]; }
  if ((b.themeT || 0) > (out.themeT || 0)) { out.theme = b.theme; out.themeT = b.themeT; }
  out.setup = !!(a.setup || b.setup);
  out.t = Math.max(a.t || 0, b.t || 0);
  return out;
}
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function gz(str, back) {
  const cs = back ? new DecompressionStream('gzip') : new CompressionStream('gzip');
  const data = back ? str : new TextEncoder().encode(str);
  const out = new Response(new Blob([data]).stream().pipeThrough(cs));
  return back ? await out.text() : new Uint8Array(await out.arrayBuffer());
}
async function fbDecode(doc) {
  const f = (doc && doc.fields) || {};
  const t = +((f.t && f.t.integerValue) || 0);
  let json = f.json && f.json.stringValue;
  if (!json && f.gz && f.gz.bytesValue) json = await gz(unb64(f.gz.bytesValue), true);
  return json ? Object.assign(JSON.parse(json), { t }) : null;
}
async function fbEncode(st) {
  const json = JSON.stringify(st), fields = { t: { integerValue: String(st.t || Date.now()) }, v: { integerValue: '1' } };
  if (window.CompressionStream) { try { fields.gz = { bytesValue: b64(await gz(json)) }; return { fields }; } catch (e) {} }
  fields.json = { stringValue: json }; return { fields };
}
function fbSoon() { if (!fbUser) return; clearTimeout(fbT); fbT = setTimeout(() => fbSync(), 2500); }
async function fbSync() {
  if (!fbUser || !fbCfg() || APPAUTH) return; if (fbBusy) { fbAgain = true; return; } fbBusy = true; fbErr = '';
  try {
    const tok = await fbUser.getIdToken(), url = FS_URL() + encodeURIComponent(fbUser.uid), hd = { Authorization: 'Bearer ' + tok };
    const r = await fetch(url, { headers: hd });
    let remote = null;
    if (r.ok) remote = await fbDecode(await r.json());
    else if (r.status !== 404) throw new Error(r.status === 403 ? 'Firebase no dio permiso: revisa las reglas de Firestore.' : 'Firebase respondió ' + r.status + '.');
    /* Si estás escribiendo en Ajustes, espera a que termines para no pisar lo que escribes */
    const ae0 = document.activeElement;
    if (setShown() && ae0 && /^(INPUT|TEXTAREA|SELECT)$/.test(ae0.tagName) && $('#dlgin').contains(ae0)) { fbBusy = false; fbSoon(); return; }
    const local = JSON.parse(JSON.stringify(S));
    /* La primera vez que este aparato entra a la cuenta, manda lo guardado en la nube (nivel, día, ajustes) y se le suma lo de aquí */
    const first = local.fbUid !== fbUser.uid;
    const merged = !remote ? local : (first || (remote.t || 0) > (local.t || 0)) ? mergeState(remote, local) : mergeState(local, remote);
    merged.fbUid = fbUser.uid;
    const sig = o => JSON.stringify(Object.assign({}, o, { t: 0 }));
    if (sig(merged) !== sig(local)) {
      adoptState(merged); searchIdx = null; zhIdx = null; enIdx = null;
      const ae = document.activeElement, typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
      if (setShown()) openSettings('sync'); /* Ajustes muestra al instante tus claves y niveles de la nube */
      else if (!$('#dlg').open && !typing) render();
      else fbRedraw = true;
    }
    if (!remote || sig(merged) !== sig(remote)) {
      const w = await fetch(url, { method: 'PATCH', headers: Object.assign({ 'Content-Type': 'application/json' }, hd), body: JSON.stringify(await fbEncode(Object.assign({}, S, { t: S.t || Date.now() }))) });
      if (!w.ok) throw new Error(w.status === 403 ? 'Firebase no dio permiso: revisa las reglas de Firestore.' : 'No pude guardar en Firebase (' + w.status + ').');
    }
    fbLast = Date.now();
  } catch (e) { fbErr = e && e.message ? e.message : 'Sin conexión.'; }
  fbBusy = false; drawSync();
  if (fbAgain) { fbAgain = false; fbSoon(); }
}
async function fbInit() {
  const c = fbCfg(); if (!c) return;
  if (APPAUTH) showAppAuth();
  try { await loadScript('fb-app.js'); await loadScript('fb-auth.js'); } catch (e) { fbErr = 'No pude cargar el inicio de sesión.'; if (APPAUTH) $('#appAuthErr').textContent = fbErr; return; }
  if (!firebase.apps.length) firebase.initializeApp(c);
  if (APPAUTH) { const g = $('#appAuthGo'); g.disabled = false; g.textContent = 'Entrar con Google'; }
  try { const rr = await firebase.auth().getRedirectResult(); if (APPAUTH && rr && rr.user) appHandoff(rr); } catch (e) { fbErr = fbMsg(e); }
  firebase.auth().onAuthStateChanged(u => { fbUser = u; fbReady = true; drawSync(); if (u) fbSync(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') fbSync(); });
  setInterval(() => { if (document.visibilityState === 'visible') fbSync(); }, 90e3);
}
function fbMsg(e) {
  const c = (e && e.code) || '';
  if (c === 'auth/unauthorized-domain') return 'Falta agregar este dominio en Firebase → Authentication → Settings → Authorized domains.';
  if (c === 'auth/operation-not-allowed') return 'Activa Google en Firebase → Authentication → Sign-in method.';
  if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return '';
  return (e && e.message) || 'No pude iniciar sesión.';
}
const APPAUTH = /[?&]appauth=1/.test(location.search) && !NATIVE;
function appHandoff(r) {
  const c = r && (r.credential || (firebase.auth.GoogleAuthProvider.credentialFromResult && firebase.auth.GoogleAuthProvider.credentialFromResult(r)));
  const t = c && c.idToken; if (!t) return false;
  const box = $('#appAuth'); if (box) box.querySelector('p').textContent = 'Listo. Volviendo a la app…';
  location.href = 'intent://auth#Intent;scheme=bambu;package=app.bambu.zhu;S.t=' + encodeURIComponent(t) + ';end';
  return true;
}
function showAppAuth() {
  const d = document.createElement('div'); d.id = 'appAuth';
  d.style.cssText = 'position:fixed;inset:0;z-index:99;display:flex;align-items:center;justify-content:center;padding:20px;background:var(--bg)';
  d.innerHTML = `<div class="card" style="max-width:420px;text-align:center"><h2 style="margin-top:0">Conectar la app de Bambú</h2><p class="mute">Entra con tu cuenta de Google y la app quedará sincronizada con esta página.</p><button class="btn pri" id="appAuthGo" disabled>Cargando…</button><p class="small" id="appAuthErr" style="color:var(--bad)"></p></div>`;
  document.body.append(d);
  $('#appAuthGo').onclick = async () => {
    if (!window.firebase || !firebase.apps.length) return;
    const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    try { const r = await firebase.auth().signInWithPopup(p); if (!appHandoff(r)) $('#appAuthErr').textContent = 'Google no devolvió el acceso. Prueba otra vez.'; }
    catch (e) { if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) { try { await firebase.auth().signInWithRedirect(p); } catch (e2) { $('#appAuthErr').textContent = fbMsg(e2); } } else $('#appAuthErr').textContent = fbMsg(e); }
  };
}
window.bambuNativeAuth = async tok => {
  for (let i = 0; i < 100 && !(window.firebase && firebase.apps && firebase.apps.length); i++) await new Promise(r => setTimeout(r, 100));
  try { await firebase.auth().signInWithCredential(firebase.auth.GoogleAuthProvider.credential(tok)); fbErr = ''; toast('Listo, la app quedó conectada a tu cuenta.'); }
  catch (e) { fbErr = fbMsg(e); }
  drawSync();
};
async function fbLogin() {
  if (NATIVE && NATIVE.openUrl) { NATIVE.openUrl(location.origin + location.pathname + '?appauth=1'); fbErr = ''; toast('Se abrió Chrome: entra con Google ahí y vuelves solo a la app.', 5000); return; }
  const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
  try { await firebase.auth().signInWithPopup(p); }
  catch (e) { if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) { try { await firebase.auth().signInWithRedirect(p); } catch (e2) { fbErr = fbMsg(e2); } } else fbErr = fbMsg(e); }
  drawSync();
}
function drawSync() {
  const box = $('#syncBox'); if (!box) return;
  if (inClaude()) { box.innerHTML = '<p class="small mute">Dentro de Claude tu progreso ya se guarda en tu cuenta de Claude.</p>'; return; }
  if (!fbCfg()) { box.innerHTML = '<p class="small mute">Aún no está activada. Cuando lo esté, entras con Google y tu progreso, tus palabras y tus claves quedan iguales en el celu y la compu.</p>'; return; }
  const err = fbErr ? `<p class="small" style="color:var(--bad)">${esc(fbErr)}</p>` : '';
  if (!fbReady) { box.innerHTML = '<p class="small mute">Cargando…</p>' + err; return; }
  if (!fbUser) { box.innerHTML = `<p class="small mute">Entra con la misma cuenta de Google en el celu y en la compu. Tu progreso, tus palabras y tus claves de IA se guardan solo para tu cuenta.</p><button class="btn pri sm" id="fbIn">Entrar con Google</button>${err}`; $('#fbIn').onclick = fbLogin; return; }
  const when = fbLast ? new Date(fbLast).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
  box.innerHTML = `<p class="small" style="margin:0">Conectado como <b>${esc(fbUser.email || fbUser.displayName || 'tu cuenta')}</b>.</p><p class="small mute" style="margin:2px 0 8px">${fbBusy ? 'Sincronizando…' : when ? 'Última sincronización: ' + when + '.' : ''}</p><div class="row"><button class="btn sm" id="fbNow">Sincronizar ahora</button><button class="btn sm ghost" id="fbOut">Salir</button></div>${err}`;
  $('#fbNow').onclick = () => { drawSync(); fbSync(); };
  $('#fbOut').onclick = async () => { await firebase.auth().signOut(); fbLast = 0; drawSync(); };
}
$('#dlg').addEventListener('close', () => { if (fbRedraw) { fbRedraw = false; render(); } });
fbInit();


function exportAnki() {
  const L = S.lang, rows = Object.keys(S.srs).filter(k => k.startsWith(L + '|')).map(wordById).filter(Boolean);
  if (!rows.length) { toast('Aún no tienes palabras en repaso.'); return; }
  const clean = s => String(s || '').replace(/[\t\n]/g, ' ');
  const txt = rows.map(w => L === 'zh' ? [w.h, clean(w.py) + '<br>' + clean(w.m)].join('\t') : [w.h, clean(w.m)].join('\t')).join('\n');
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' })); a.download = 'ritmo-' + L + '-anki.txt'; document.body.appendChild(a); a.click(); a.remove();
    toast('Archivo listo: impórtalo en Anki con Archivo → Importar.');
  } catch (e) { navigator.clipboard && navigator.clipboard.writeText(txt).then(() => toast('Copiado: pégalo en un .txt e impórtalo en Anki.')); }
}

/* ===== App instalable (solo en la versión local o publicada) ===== */
try { if (!inClaude() && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
if ('serviceWorker' in navigator && !inClaude() && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  let swReloaded = false; const hadCtl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtl && !swReloaded) { swReloaded = true; location.reload(); } });
}

/* ===== Inicio ===== */
if (S.exam.en === 'IELTS') S.exam.en = 'IELTS Academic';
applyTheme();
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S.theme === 'auto') applyTheme(); }); } catch (e) {}
const h0 = (location.hash || '').slice(1), alias = { trazos: 'practicar', hablar: 'practicar' };
view = NAV.some(n => n[0] === (alias[h0] || h0)) ? (alias[h0] || h0) : 'hoy';
/* Al abrir la app empieza por los repasos que ya tocan; después te lleva a las palabras nuevas */
if ((!h0 || h0 === 'hoy') && S.setup) { autoDay(); if (dueIds(S.lang).length) view = 'repasar'; }
let openDay = todayKey();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || todayKey() === openDay) return;
  openDay = todayKey(); rv = null; if ($('#dlg').open) return render();
  autoDay(); go(dueIds(S.lang).length ? 'repasar' : view === 'repasar' ? 'aprender' : view);
});
if (alias[h0]) prTab = h0;
$$('main > section').forEach(s => s.hidden = s.id !== 'v-' + view);
setLang(S.lang);
/* La bienvenida sale una sola vez: quien ya tiene palabras o actividad no la vuelve a ver, y cerrarla también cuenta. */
if (!S.setup && !APPAUTH) { if (Object.keys(S.srs || {}).length || Object.keys(S.log || {}).length) { S.setup = true; save(); } else setTimeout(() => { openSettings(); S.setup = true; save(); }, 300); }
}
