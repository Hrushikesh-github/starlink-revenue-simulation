'use strict';
{ // map and table of every country
const $ = i => document.getElementById(i), A = RESULTS.all, SIX = new Set(RESULTS.six), W = WORLD, BLOCK = { CHN: 'China', RUS: 'Russia', IRN: 'Iran', PRK: 'North Korea', BLR: 'Belarus', AFG: 'Afghanistan' };
const NODATA = { TWN: 'Taiwan', ESH: 'Western Sahara', XKX: 'Kosovo', FLK: 'Falkland Islands', ATF: 'French Southern Territories' }, C = ['#fbe7ae', '#f7c948', '#e89a12', '#b3621a', '#6b3410'];
const VIEW = [
  { v: c => c[6], b: [.1, .5, 2, 5], k: ['Under $0.1bn', '$0.1bn to $0.5bn', '$0.5bn to $2bn', '$2bn to $5bn', 'Over $5bn'], n: 'Maximum revenue a year in 2031.' },
  { v: c => c[13] == null ? null : (c[15] + c[16]) / 2, b: [.01, .05, .25, 1], k: ['Under $10m', '$10m to $50m', '$50m to $250m', '$250m to $1bn', 'Over $1bn'], n: "Revenue a year by the end of 2031, if Starlink keeps growing as it does today. The colors show the middle of my low and high scenarios. Countries in the same income group grow at the same pace here, so a single country is a rough estimate." },
  { v: c => c[11], b: [2, 10, 50, 150], k: ['Under 2', '2 to 10', '10 to 50', '50 to 150', 'Over 150'], n: 'Satellites directly above each country at any moment in 2031, on average over a full day, with 15,000 in orbit. Homes can also use satellites beyond the border.' }];
const num = v => v < .05 && v > 0 ? 'under 0.1' : v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en-US'), rng = (a, b, p = '', q = '') => { a = b; const x = num(a), y = num(b), f = s => s.startsWith('under') ? `under ${p}0.1` : p + s; return (x === y ? f(x) : `${f(x)} to ${f(y)}`) + q; };
const amt = v => v < .001 ? 'under $1 million' : v < .0995 ? `$${Math.round(v * 1000)} million` : `$${v.toFixed(1)} billion`, ppl = v => v < .001 ? 'under 1,000' : v < .0995 ? (Math.round(v * 1000) * 1000).toLocaleString('en-US') : `${v.toFixed(1)} million`;
const two = (a, b, f) => { const x = f(a), y = f(b), u = / (million|billion)$/, m = x.match(u), n = y.match(u); return x === y ? x : `${m && n && m[0] === n[0] && !x.startsWith('under') ? x.replace(u, '') : x} to ${y}`; };
let view = 0, pick = 'USA';
$('wmap').innerHTML = `<svg viewBox="95 0 890 ${W.h}" role="img" aria-label="World map of Starlink's maximum revenue by country. The same numbers are in the table below."><defs><pattern id="hat" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#e9e5d9"/><rect width="2.4" height="6" fill="#b9b2a0"/></pattern></defs>${Object.entries(W.d).map(([i, d]) => `<path data-i="${i}" d="${d}"/>`).join('')}<path id="wsel" fill="none"/></svg>`;
const paths = [...$('wmap').querySelectorAll('path[data-i]')];
function read(i) {
  const c = A[i], line = (t, v) => `<div><span>${t}</span><b>${v}</b></div>`; let s;
  if (!c) s = `<h3>${BLOCK[i] || NODATA[i] || ''}</h3><p>${BLOCK[i] ? "Not included, as Starlink isn't sold here." : "I don't have numbers for this place."}</p>`;
  else s = `<h3>${c[0]}</h3>${SIX.has(i) ? "<p>Starlink's revenue from this country isn't included in the totals.</p>" : ''}` + line('Homes', num(c[1]) + ' million') + line('Maximum subscribers', rng(c[3], c[4], '', ' million')) + line('Maximum revenue a year', rng(c[5], c[6], '$', ' billion')) + (c[13] == null ? line("At today's growth, end of 2031", "Not sold there today") : line("Subscribers at today's growth", two(c[13], c[14], ppl)) + line("Revenue a year at today's growth", two(c[15], c[16], amt))) + line('Satellites directly above the country', num(c[11])) + line('Satellites one home there can reach', num(c[12]));
  $('wread').innerHTML = s.replace('<div>', '<section><div>') + (c ? "</section><p class=\"note\">The first satellite number counts every satellite over the whole country. The second counts the ones a single home can connect to, up to about 650 km away. In a large country a home can't reach them all, and in a small one it also reaches satellites beyond the border.</p>" : ''); $('wsel').setAttribute('d', W.d[i] || 'M0 0');
}
function paint() {
  const V = VIEW[view]; paths.forEach(p => { const i = p.dataset.i, c = A[i]; let f = '#cfc9ba'; if (c) { const v = V.v(c); f = view < 2 && SIX.has(i) ? 'url(#hat)' : v == null ? '#cfc9ba' : C[V.b.filter(x => v >= x).length]; } p.setAttribute('fill', f); });
  $('wkey').innerHTML = V.k.map((t, i) => `<span><i style="background:${C[i]}"></i>${t}</span>`).join('') + (view < 2 ? '<span><i class="hat"></i>Left out, but could open</span>' : '') + `<span><i style="background:#cfc9ba"></i>${view < 2 ? 'Left out, or no data' : 'No data'}</span>`; $('wnote').textContent = V.n;
  document.querySelectorAll('#wtabs button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.w === view));
}
$('wtabs').onclick = e => { const w = e.target.dataset.w; if (w) { view = +w; paint(); } };
$('wmap').onclick = e => { const i = e.target.dataset.i; if (i) { pick = i; read(i); } };
$('wmap').onpointermove = e => { if (e.pointerType === 'mouse' && e.target.dataset.i) read(e.target.dataset.i); }; $('wmap').onpointerleave = () => read(pick);
const COL = [['Country', c => c[0]], ['Homes, millions', c => c[1]], ['Maximum subscribers, millions', c => c[4]], ['Maximum revenue, $bn a year', c => c[6]], ["Revenue at today's growth, $bn a year", c => c[16] ?? -1], ['Satellites above', c => c[11]]];
let by = 3, up = false;
function table() {
  const q = $('wq').value.trim().toLowerCase(), f = COL[by][1], R = Object.entries(A).filter(([, c]) => c[0].toLowerCase().includes(q)).sort(([, a], [, b]) => { const x = f(a), y = f(b); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * (up ? 1 : -1); });
  $('wtab').innerHTML = `<thead><tr>${COL.map((c, i) => `<th aria-sort="${i === by ? (up ? 'ascending' : 'descending') : 'none'}"><button data-c="${i}">${c[0]}${i === by ? (up ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}</tr></thead><tbody>` + (R.map(([i, c]) => `<tr data-i="${i}"><th>${c[0]}${SIX.has(i) ? '<small>not in the totals</small>' : ''}</th><td>${num(c[1])}</td><td>${rng(c[3], c[4])}</td><td>${rng(c[5], c[6])}</td><td>${c[13] == null ? '–' : two(c[15], c[16], v => v < .005 ? 'under 0.01' : v < .0995 ? v.toFixed(2) : v.toFixed(1))}</td><td>${num(c[11])}</td></tr>`).join('') || '<tr><td colspan="6">No country with that name.</td></tr>') + '</tbody>';
}
$('wtab').onclick = e => { const b = e.target.closest('button'); if (b) { const n = +b.dataset.c; up = n === by ? !up : n === 0; by = n; table(); $('wtab').querySelector(`[data-c="${n}"]`).focus(); } };
$('wq').oninput = table; paint(); read(pick); table();
}
