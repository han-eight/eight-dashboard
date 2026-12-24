// ---------- 日付と初期値（日本時間の「昨日」を基準にする） ----------
const JST = new Date(Date.now() + 9 * 3600e3 - 86400e3);
const pad = (n) => String(n).padStart(2, '0');
const ymAdd = (ym, k) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + k, 1)); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1); };
const last = (ym) => { const [y, m] = ym.split('-').map(Number); return ym + '-' + pad(new Date(Date.UTC(y, m, 0)).getUTCDate()); };
const NOW = JST.getUTCFullYear() + '-' + pad(JST.getUTCMonth() + 1);
const monthVals = (ym) => ({ month: ym, year: ym.slice(0, 4), pyear: String(+ym.slice(0, 4) - 1), m_start: ym + '-01', m_end: last(ym) });
const expVals = (ym) => ({ emonth: ym, e_start: ym + '-01', e_end: last(ym), p_start: ymAdd(ym, -1) + '-01', p_end: last(ymAdd(ym, -1)) });
dash.setParams({ ...monthVals(NOW), ...expVals(ymAdd(NOW, -1)), store: '全店', by: 'sales', rank: '', mtg: '店長会議', mdate: '' });
// 年の切り替え：新しい年の「日商予実」タブがまだ無いときは、前の年の12月を表示する（切り替えは下の onData）
let BASE = NOW;
function yearNote() { document.querySelectorAll('#year-note').forEach((e) => { e.hidden = BASE === NOW || tabNow === 'keihi' || tabNow === 'gijiroku'; }); }

// ---------- 読み込み：シートを行データに直すだけ ----------
const salesFn = ({ answer, args }) => {
  const V = answer && answer.values; if (!V) throw new Error('シートの中身を読めませんでした');
  const year = +String(args.range).match(/20\d\d/)[0];
  const n = (s) => { s = String(s ?? '').replace(/[,\s¥円]/g, ''); const neg = /^\(.*\)$/.test(s); const v = parseFloat(s.replace(/[()]/g, '')); return Number.isFinite(v) ? (neg ? -v : v) : null; };
  const rows = []; let m = 0, c = null;
  for (const r of V) {
    const a = String(r[0] ?? '').normalize('NFKC').trim(); let q;
    if ((q = a.match(/^(\d{1,2})月$/))) { m = +q[1]; const h = r.map((x) => String(x ?? '').trim()); if (h.includes('合計（税抜）')) c = { b: h.indexOf('予算 税抜'), s: h.indexOf('合計（税抜）'), g: h.lastIndexOf('来客人数') }; }
    else if (m && c && (q = a.match(/^(\d{1,2})日$/))) rows.push({ ym: year + '-' + String(m).padStart(2, '0'), day: +q[1], budget: n(r[c.b]) || 0, sales: n(r[c.s]) || 0, guests: c.g < 0 ? 0 : n(r[c.g]) || 0 });
  }
  return { columns: ['ym', 'day', 'budget', 'sales', 'guests'], rows };
};
const costFn = ({ answer }) => {
  const V = answer && answer.values; if (!V) throw new Error('シートの中身を読めませんでした');
  const n = (s) => { const v = parseFloat(String(s ?? '').replace(/[,\s¥円]/g, '')); return Number.isFinite(v) ? v : 0; };
  const t = new Date(Date.now() + 9 * 3600e3), nowM = t.getUTCFullYear() * 12 + t.getUTCMonth();
  const rows = []; let c = null, names = [], pos = null, ym = '';
  for (let i = 0; i < V.length; i++) {
    const r = V[i], h = r.map((x) => String(x ?? '').replace(/\s/g, '')), a = h[0] ? h[0].normalize('NFKC') : '';
    const k = h.findIndex((x) => x.startsWith('日次原価')); let q;
    if (k > 0) { c = { cost: k, sales: h.findIndex((x) => x.startsWith('売上合計')), labor: h.findIndex((x) => x.startsWith('日次人件費')) }; names = (V[i + 1] || []).slice(0, k).map((x) => String(x ?? '').replace(/\s/g, '')); }
    if ((q = a.match(/^(\d{1,2})月$/))) {
      const mm = +q[1] - 1;
      if (pos === null) { pos = Math.floor(nowM / 12) * 12 + mm; if (pos - nowM > 3) pos -= 12; if (nowM - pos > 8) pos += 12; }
      else { let p = Math.floor(pos / 12) * 12 + mm; if (p >= pos) p -= 12; pos = p; }
      ym = Math.floor(pos / 12) + '-' + String((pos % 12) + 1).padStart(2, '0');
    } else if (ym && c && /^\d{1,2}$/.test(a)) {
      rows.push({ kind: 'day', ym, day: +a, name: '', cost: n(r[c.cost]), sales: n(r[c.sales]), labor: n(r[c.labor]) });
      for (let j = 2; j < c.cost; j++) { const v = n(r[j]); if (v) rows.push({ kind: 'sup', ym, day: +a, name: names[j] || 'その他', cost: v, sales: 0, labor: 0 }); }
    }
  }
  return { columns: ['kind', 'ym', 'day', 'name', 'cost', 'sales', 'labor'], rows };
};
const minutesFn = ({ answer }) => {
  const V = answer && answer.values; if (!V) throw new Error('シートの中身を読めませんでした');
  const rows = [], H = V[0] || [];
  for (let j = 1; j < H.length; j++) if (/^20\d\d/.test(H[j] || '')) for (let i = 1; i < V.length; i++) {
    const text = String(V[i][j] ?? '').trim(); const topic = String(V[i][0] ?? '').trim().split('\n').map((x) => x.trim()).filter(Boolean);
    if (text && topic.length) rows.push({ date: H[j], topic: /^[QSC]$/.test(topic[0]) ? topic.slice(0, 2).join('　') : topic[0], text });
  }
  return { columns: ['date', 'topic', 'text'], rows };
};
const freeeFn = ({ answer }) => {
  const T = answer && answer.trial_pl_sections; if (!T) throw new Error('freeeの試算表を読めませんでした');
  const S = { 2617979: '南大門', 3405963: '帆立家', 3642699: '柿源', 3859564: 'ミルティーロ千歳', 4197310: 'ミルティーロ新町' }, rows = [];
  for (const b of T.balances) if (b.account_item_name) for (const s of b.sections || []) {
    const d = s.items || s.partners || [];
    const list = d.length ? d : [{ name: '未選択', closing_balance: s.closing_balance }];
    for (const x of list) if (x.closing_balance) rows.push({ store: S[s.id], category: b.account_category_name, account: b.account_item_name, name: x.name, amount: x.closing_balance });
  }
  return { columns: ['store', 'category', 'account', 'name', 'amount'], rows };
};
const abcSheetFn = ({ answer }) => {
  const V = answer && answer.values; if (!V) throw new Error('シートの中身を読めませんでした');
  const n = (s) => { const v = parseFloat(String(s ?? '').replace(/[,\s¥円]/g, '')); return Number.isFinite(v) ? v : 0; };
  return { columns: ['ym', 'store', 'name', 'qty', 'sales'], rows: V.slice(1).filter((r) => r[0] && r[2]).map((r) => ({ ym: String(r[0]).replace(/^(\d{4})\D(\d{1,2}).*$/, (_, y, m) => y + '-' + m.padStart(2, '0')), store: r[1], name: r[2], qty: n(r[3]), sales: n(r[4]) })) };
};
const squareFn = ({ answer }) => {
  if (!answer || !answer.data) throw new Error('スクエアの商品データを読めませんでした');
  const g = {};
  for (const r of answer.data) {
    const store = r['ItemSales.location_name'] === 'ミルティーロ青森' ? 'ミルティーロ新町' : r['ItemSales.location_name'] === 'ミルティーロ' ? 'ミルティーロ千歳' : r['ItemSales.location_name'];
    const name = r['ItemSales.item_name'] || '（名前なし）', k = store + '|' + name;
    g[k] = g[k] || { store, name, qty: 0, sales: 0 }; g[k].qty += +r['ItemSales.net_quantity'] || 0; g[k].sales += +r['ItemSales.item_net_sales_with_tax'] || 0;
  }
  return { columns: ['store', 'name', 'qty', 'sales'], rows: Object.values(g) };
};
const IDS = ['nandaimon', 'hotateya', 'kakigen', 'chitose', 'shinmachi'];
for (const s of IDS) {
  dash.loader('sales_' + s, { description: '月の見出しの下にある日ごとの行から、予算（税抜）・合計（税抜）・来客人数を取り出す', fn: salesFn });
  dash.loader('cost_' + s, { description: '月の見出しの下にある日ごとの行から、原価・売上・人件費と仕入れ先ごとの金額を取り出す', fn: costFn });
}
for (const s of ['nandaimon', 'hotateya']) dash.loader('ly_' + s, { description: '去年の日ごとの売上を取り出す', fn: salesFn });
for (const s of ['tencho', 'nandaimon', 'hotateya', 'kakigen']) dash.loader('min_' + s, { description: '日付の列ごとに、議題と内容を1行ずつにする', fn: minutesFn });
for (const s of ['exp_cur', 'exp_prev', 'par_cur', 'par_prev']) dash.loader(s, { description: '部門×勘定科目×内訳を1行ずつにする', fn: freeeFn });
dash.loader('abc_usen', { description: '月・店舗・商品・出数・売上の表をそのまま読む', fn: abcSheetFn });
dash.loader('abc_square', { description: '同じ商品のバリエーションを1つにまとめる', fn: squareFn });

// ---------- 計算 ----------
dash.calc('daily', {
  title: '日ごとの数字（店舗別）', description: '選んだ月の、店舗ごと・日ごとの売上・予算・客数・原価・人件費と、その日までの累計の率',
  inputs: [...IDS.map((s) => 'sales_' + s), ...IDS.map((s) => 'cost_' + s)],
  fn: (s1, s2, s3, s4, s5, c1, c2, c3, c4, c5) => {
    const ym = dash.params().month, N = ['南大門', '帆立家', '柿源', 'ミルティーロ千歳', 'ミルティーロ新町'], out = [];
    const one = [s1, s2, s3, s4, s5].map((s, i) => {
      const cost = [c1, c2, c3, c4, c5][i].filter((r) => r.kind === 'day' && r.ym === ym);
      const days = s.filter((r) => r.ym === ym), end = Math.max(0, ...days.filter((r) => r.sales > 0).map((r) => r.day)), cend = Math.max(0, ...cost.filter((r) => r.sales > 0).map((r) => r.day));
      return days.map((r) => { const c = cost.find((x) => x.day === r.day && x.day <= cend) || {}; return { day: r.day, budget: r.budget, sales: r.sales, guests: r.day <= end ? r.guests : 0, done: r.day <= end, cost: c.cost || 0, csales: c.sales || 0, labor: c.labor || 0, cdone: r.day <= cend }; });
    });
    const sum = (store, list) => {
      let c = 0, v = 0, l = 0; const D = [...new Set(list.flat().map((r) => r.day))].sort((a, b) => a - b);
      for (const day of D) {
        const R = list.flat().filter((r) => r.day === day), t = (k) => R.reduce((a, r) => a + r[k], 0);
        c += t('cost'); v += t('csales'); l += t('labor'); const cdone = R.some((r) => r.cdone);
        out.push({ store, day, sales: t('sales'), budget: t('budget'), guests: t('guests'), done: R.some((r) => r.done), costRate: cdone && v ? c / v : null, laborRate: cdone && v ? l / (v * 1.1) : null });
      }
    };
    one.forEach((r, i) => sum(N[i], [r])); sum('ミルティーロ合計', [one[3], one[4]]); sum('全店', one);
    return out;
  },
});
dash.calc('kpi', {
  title: '店舗ごとのまとめ', description: '売上が入っている最後の日までの累計。ペース差はその日までの日別予算との差。全店のペース差は予算のある店舗だけで計算',
  inputs: [...IDS.map((s) => 'sales_' + s), ...IDS.map((s) => 'cost_' + s), 'ly_nandaimon', 'ly_hotateya'],
  fn: (s1, s2, s3, s4, s5, c1, c2, c3, c4, c5, y1, y2) => {
    const ym = dash.params().month, lym = +ym.slice(0, 4) - 1 + ym.slice(4), N = ['南大門', '帆立家', '柿源', 'ミルティーロ千歳', 'ミルティーロ新町'];
    const S = (a, k) => a.reduce((t, r) => t + r[k], 0);
    const one = [s1, s2, s3, s4, s5].map((s, i) => {
      const d = s.filter((r) => r.ym === ym), end = Math.max(0, ...d.filter((r) => r.sales > 0).map((r) => r.day)), u = d.filter((r) => r.day <= end);
      const cd = [c1, c2, c3, c4, c5][i].filter((r) => r.kind === 'day' && r.ym === ym), ce = Math.max(0, ...cd.filter((r) => r.sales > 0).map((r) => r.day)), cu = cd.filter((r) => r.day <= ce);
      const y = [y1, y2][i];
      return { store: N[i], end, actual: S(u, 'sales'), budget: S(d, 'budget'), pace: S(u, 'budget'), guests: S(u, 'guests'), stars: u.filter((r) => r.sales > 0 && r.budget > 0 && r.sales >= r.budget).length, cost: S(cu, 'cost'), csales: S(cu, 'sales'), labor: S(cu, 'labor'), ly: y && end ? S(y.filter((r) => r.ym === lym && r.day <= end), 'sales') : 0 };
    });
    const fin = (store, R, total) => {
      const t = (k) => R.reduce((a, r) => a + r[k], 0), B = R.filter((r) => r.pace > 0), bt = (k) => B.reduce((a, r) => a + r[k], 0);
      const actual = t('actual'), pace = bt('pace'), budget = bt('budget'), ly = total ? 0 : t('ly');
      return { store, end: Math.max(...R.map((r) => r.end)), actual, budget: budget || null, pace, diff: pace ? bt('actual') - pace : null, progress: budget ? bt('actual') / budget : null, paceAt: budget ? pace / budget : null,
        landing: pace ? Math.round(B.reduce((a, r) => a + r.actual + (r.budget - r.pace) * (r.actual / r.pace), 0)) : null, yoy: ly ? actual / ly : null, stars: total ? null : t('stars'), guests: t('guests'), unit: t('guests') ? Math.round(actual / t('guests')) : null,
        cost: t('cost'), labor: t('labor'), costRate: t('csales') && t('cost') ? t('cost') / t('csales') : null, laborRate: t('csales') && t('labor') ? t('labor') / (t('csales') * 1.1) : null };
    };
    return [...one.map((r) => fin(r.store, [r])), fin('ミルティーロ合計', [one[3], one[4]], true), fin('全店', one, true)];
  },
});
dash.calc('suppliers', {
  title: '仕入れ先ごとの合計', description: '選んだ月・店舗の仕入れを仕入れ先ごとに足したもの', inputs: IDS.map((s) => 'cost_' + s),
  fn: (c1, c2, c3, c4, c5) => {
    const p = dash.params(), N = ['南大門', '帆立家', '柿源', 'ミルティーロ千歳', 'ミルティーロ新町'], g = {};
    [c1, c2, c3, c4, c5].forEach((c, i) => { if (p.store === '全店' || p.store === N[i] || (p.store === 'ミルティーロ合計' && i > 2)) for (const r of c) if (r.kind === 'sup' && r.ym === p.month) g[r.name] = (g[r.name] || 0) + r.cost; });
    const total = Object.values(g).reduce((a, b) => a + b, 0);
    return Object.entries(g).map(([name, amount]) => ({ name, amount, share: amount / total })).sort((a, b) => b.amount - a.amount);
  },
});
dash.calc('expenses', {
  title: '経費（今月と前の月）', description: '勘定科目を大きな項目にまとめ、選んだ月と前の月を並べたもの。水道光熱費は品目、ほかは取引先で分ける', inputs: ['exp_cur', 'exp_prev', 'par_cur', 'par_prev'],
  fn: (cur, prev, pcur, pprev) => {
    const st = dash.params().store, hit = (r) => st === '全店' || r.store === st || (st === 'ミルティーロ合計' && r.store.startsWith('ミルティーロ')), g = {};
    const G = { 仕入高: '仕入れ', 給料手当: '人件費', 雑給: '人件費', 法定福利費: '人件費', 役員報酬: '人件費', 賞与: '人件費', 地代家賃: '家賃', 水道光熱費: '水道光熱費' };
    const add = (rows, k, items) => { for (const r of rows) {
      if (!hit(r)) continue; const sales = r.category === '売上高'; if (!sales && r.category !== '販売管理費' && r.category !== '当期商品仕入') continue;
      if ((r.account === '水道光熱費') !== items) continue;
      const group = sales ? '売上' : G[r.account] || r.account; let name = sales ? '売上' : group === '人件費' ? r.account : r.name.split('/')[0]; if (name === '未選択') name = '内訳の登録なし';
      const key = group + '|' + name; g[key] = g[key] || { group, name, cur: 0, prev: 0 }; g[key][k] += r.amount;
    } };
    add(cur, 'cur', true); add(prev, 'prev', true); add(pcur, 'cur', false); add(pprev, 'prev', false);
    return Object.values(g).map((r) => ({ ...r, diff: r.cur - r.prev }));
  },
});
dash.calc('abc_rank', {
  title: '商品ABCランク', description: '大きい順に足して70%までがA、90%までがB、残りがC', inputs: ['abc_usen', 'abc_square'],
  fn: (usen, square) => {
    const p = dash.params(), R = [...usen.filter((r) => r.ym === p.month), ...square].filter((r) => r.store === p.store && r.sales > 0), by = p.by === 'qty' ? 'qty' : 'sales';
    const total = R.reduce((a, r) => a + r[by], 0); let cum = 0;
    return R.sort((a, b) => b[by] - a[by]).map((r, i) => { const before = cum / total; cum += r[by]; return { no: i + 1, rank: before < 0.7 ? 'A' : before < 0.9 ? 'B' : 'C', name: r.name, qty: r.qty, sales: r.sales, share: r[by] / total }; });
  },
});
dash.calc('minutes', {
  title: '議事録', description: '選んだ会議の議題と内容', inputs: ['min_tencho', 'min_nandaimon', 'min_hotateya', 'min_kakigen'],
  fn: (tencho, nandaimon, hotateya, kakigen) => ({ 店長会議: tencho, 南大門: nandaimon, 帆立家: hotateya, 柿源: kakigen })[dash.params().mtg] || [],
});

// ---------- 表示の部品 ----------
const h = (tag, props, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) if (v != null) k === 'class' ? (e.className = v) : e.setAttribute(k, v); e.append(...kids.flat().filter((x) => x != null)); return e; };
const yen = (v) => v == null ? '—' : Math.round(v).toLocaleString('ja-JP');
const man = (v) => v == null ? '—' : (v / 1e4).toLocaleString('ja-JP', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '万';
const sgn = (v, f) => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '±') + f(Math.abs(v));
const pct = (v, d = 1) => v == null ? '—' : (v * 100).toFixed(d) + '%';
const goal = (store) => (store.startsWith('ミルティーロ') ? 0.15 : 0.35);
const LG = 0.25;
const mark = (src, where, field) => ({ 'data-source': src, 'data-where': where, 'data-field': field });
const P = () => dash.params();
const ready = (id, el) => { const d = dash.data(id); if (d.status === 'ok') return d.data;
  const msg = d.status === 'error' ? '読み込めませんでした。少し待ってから開き直してください。' : d.status === 'loading' ? '読み込んでいます…' : '';
  if (el) { const t = el.tagName; el.replaceChildren(t === 'TBODY' ? h('tr', {}, h('td', { colspan: 9, class: 'ed-note' }, msg)) : t === 'UL' ? h('li', { class: 'ed-note' }, msg) : t === 'SELECT' ? '' : h('p', { class: 'ed-note' }, msg)); } return null; };
const word = (name, id, f) => dash.draw(name, (el) => { const d = dash.data(id); el.textContent = d.status === 'ok' ? f(d.data, el) : '—'; });

// ---------- 切り替え ----------
const press = (attr, v) => document.querySelectorAll('[' + attr + ']').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute(attr) === v)));
let tabNow = 'gaiyo';
const pick = (store) => { press('data-store', store); dash.setParams({ store }); };
const show = (id) => {
  tabNow = id; yearNote();
  document.querySelectorAll('.ed-tab').forEach((b) => { const on = b.dataset.tab === id; b.setAttribute('aria-selected', String(on)); const s = document.getElementById(b.dataset.tab); if (s) s.hidden = !on; });
  document.querySelectorAll('#store-bar').forEach((b) => { b.hidden = id === 'gaiyo' || id === 'gijiroku'; });
  document.querySelectorAll('.ed-chip[data-for]').forEach((b) => { b.hidden = !b.dataset.for.split(' ').includes(id); });
  document.querySelectorAll('#month-box').forEach((b) => { b.hidden = id === 'keihi' || id === 'gijiroku'; });
  document.querySelectorAll('#emonth-box').forEach((b) => { b.hidden = id !== 'keihi'; });
  if (id === 'abc' && ['全店', 'ミルティーロ合計'].includes(P().store || '全店')) pick('南大門');
};
document.querySelectorAll('.ed-tab').forEach((b) => b.addEventListener('click', () => { show(b.dataset.tab); dash.setLink(b.dataset.tab); }));
document.querySelectorAll('[data-store]').forEach((b) => b.addEventListener('click', () => pick(b.dataset.store)));
document.querySelectorAll('[data-by]').forEach((b) => b.addEventListener('click', () => { press('data-by', b.dataset.by); dash.setParams({ by: b.dataset.by }); }));
document.querySelectorAll('[data-rank]').forEach((b) => b.addEventListener('click', () => { press('data-rank', b.dataset.rank); dash.setParams({ rank: b.dataset.rank }); }));
document.querySelectorAll('[data-mtg]').forEach((b) => b.addEventListener('click', () => { press('data-mtg', b.dataset.mtg); dash.setParams({ mtg: b.dataset.mtg, mdate: '' }); }));
const hash = location.hash.slice(1);
if (document.querySelector('.ed-tab[data-tab="' + (/^[a-z]+$/.test(hash) ? hash : '-') + '"]')) show(hash);
const jm = (ym) => ym.slice(0, 4) + '年' + +ym.slice(5) + '月';
const months = (draw, base, n, cur, vals) => dash.draw(draw, (sel) => { const b = base(); sel.replaceChildren(...Array.from({ length: n }, (_, i) => new Option(jm(ymAdd(b, -i)), ymAdd(b, -i)))); sel.value = P()[cur] || b; sel.onchange = () => dash.setParams(vals(sel.value)); });
months('month', () => BASE, 3, 'month', monthVals);
months('emonth', () => NOW, 8, 'emonth', expVals);
dash.onData(() => {
  if (BASE === NOW && P().month === NOW) {
    const early = +NOW.slice(5) <= 3;
    const miss = IDS.some((s) => { const d = dash.data('sales_' + s); return d.status === 'error' && (early || /parse range/i.test(d.message || '')); });
    if (miss) { BASE = (+NOW.slice(0, 4) - 1) + '-12'; dash.setParams(monthVals(BASE)); }
  }
  yearNote();
});

// ---------- 全体 ----------
const row = (d, s) => d.find((r) => r.store === s) || {};
word('lead-month', 'kpi', () => +(P().month || NOW).slice(5) + '月');
word('lead-sales', 'kpi', (d) => yen(row(d, '全店').actual));
word('lead-day', 'kpi', (d) => String(row(d, '全店').end));
const lead = (name, key, f, bad, ok) => dash.draw(name, (el) => { const d = dash.data('kpi'), v = d.status === 'ok' ? row(d.data, '全店')[key] : null; el.textContent = f(v); el.classList.toggle('ed-bad', v != null && bad(v)); el.classList.toggle('ed-ok', v != null && !!ok && !bad(v)); });
lead('lead-diff', 'diff', (v) => sgn(v, man), (v) => v < 0, 1);
lead('lead-landing', 'landing', man, () => false);
lead('lead-cost', 'costRate', pct, (v) => v > 0.35, 1);
lead('lead-labor', 'laborRate', pct, (v) => v > LG, 1);
const track = (r) => { const f = h('div', { class: 'ed-fill', 'data-ok': r.diff >= 0 ? '1' : null }), m = h('div', { class: 'ed-mark' }); f.style.width = Math.min(100, (r.progress || 0) * 100) + '%'; m.style.left = Math.min(100, (r.paceAt || 0) * 100) + '%'; return h('div', { class: 'ed-track' }, f, r.paceAt ? m : null); };
dash.draw('hero-bar', (el) => { const d = ready('kpi', el); if (!d) return; const r = row(d, '全店'); el.replaceChildren(track(r), h('div', { class: 'ed-foot2' }, h('span', {}, '月予算 ' + man(r.budget) + '円の ', h('span', mark('kpi', 'store=' + encodeURIComponent('全店'), 'progress'), pct(r.progress, 0)), ' まで到達'), r.diff == null ? null : h('span', { class: 'ed-pill', 'data-ng': r.diff < 0 ? '1' : null }, r.diff < 0 ? '予算ペースより下' : '予算ペースより上'))); });
// 円グラフ（ドーナツ）：parts は { k: 名前, v: 値, t: 横に出す文字, c: 色, s: 小さい説明 }
const PAL = ['#2f6db5', '#63a9dc', '#2a9d8f', '#e0a43a', '#98a2b3'];
const donut = (el, parts, center, label, cls) => {
  const S = 188, R = S / 2, tot = parts.reduce((a, p) => a + Math.max(0, p.v), 0) || 1;
  const svg = d3.create('svg').attr('viewBox', '0 0 ' + S + ' ' + S).attr('width', S).attr('height', S).attr('role', 'img').attr('aria-label', label + '：' + parts.map((p) => p.k + ' ' + pct(p.v / tot, 0)).join('、'));
  const g = svg.append('g').attr('transform', 'translate(' + R + ',' + R + ')'), arc = d3.arc().innerRadius(R * 0.63).outerRadius(R).cornerRadius(3).padAngle(0.016);
  g.selectAll('path').data(d3.pie().sort(null).value((p) => Math.max(0, p.v))(parts)).join('path').attr('d', arc).style('fill', (d) => d.data.c);
  g.append('text').attr('class', 'ed-dc1').attr('text-anchor', 'middle').attr('y', -10).text(center[0]);
  g.append('text').attr('class', 'ed-dc2' + (cls ? ' ' + cls : '')).attr('text-anchor', 'middle').attr('y', 18).text(center[1]);
  el.replaceChildren(h('div', { class: 'ed-donut' }, svg.node(), h('ul', { class: 'ed-dkey' }, parts.map((p) => { const i = h('i', {}); i.style.background = p.c; return h('li', {}, i, h('span', { class: 'n' }, p.k, p.s ? h('small', {}, p.s) : null), h('span', { class: 'v' }, p.t), h('b', {}, p.p || pct(p.v / tot, 0))); }))));
};
dash.draw('mix', (el) => { const d = ready('kpi', el); if (!d) return; const N = ['南大門', '帆立家', '柿源', 'ミルティーロ合計'];
  donut(el, N.map((s, i) => ({ k: s.replace('合計', ''), v: row(d, s).actual || 0, t: man(row(d, s).actual) + '円', c: PAL[i] })), ['全店', man(row(d, '全店').actual)], '店舗ごとの売上の割合'); });
dash.draw('ledger', (el) => {
  const d = ready('kpi', el); if (!d) return;
  const H = h('div', { class: 'ed-l ed-lh' }, ...['店舗', '売上', '月予算まで', 'ペース差', '原価率', '人件費率', '客単価'].map((t) => h('span', {}, t)));
  el.replaceChildren(H, ...['南大門', '帆立家', '柿源', 'ミルティーロ合計', 'ミルティーロ千歳', 'ミルティーロ新町'].map((s) => {
    const r = row(d, s), w = 'store=' + encodeURIComponent(s), sub = s === 'ミルティーロ千歳' || s === 'ミルティーロ新町';
    const c = (label, k, t, bad) => h('span', {}, h('i', {}, label), h('span', { ...mark('kpi', w, k), class: bad ? 'ed-bad' : null }, t));
    return h('div', { class: 'ed-l', 'data-sub': sub ? '1' : null, id: 'store-' + ['南大門', '帆立家', '柿源', 'ミルティーロ合計', 'ミルティーロ千歳', 'ミルティーロ新町'].indexOf(s) },
      h(sub ? 'span' : 'b', {}, s === 'ミルティーロ合計' ? 'ミルティーロ' : sub ? s.replace('ミルティーロ', '') : s), h('span', { ...mark('kpi', w, 'actual'), class: 'ed-num' }, yen(r.actual)), h('div', { class: 'ed-lbar' }, r.budget ? track(r) : h('span', { class: 'ed-note' }, '予算なし')),
      c('ペース差', 'diff', sgn(r.diff, yen), r.diff < 0), c('原価率', 'costRate', r.costRate == null ? '未入力' : pct(r.costRate), r.costRate > goal(s)), c('人件費率', 'laborRate', pct(r.laborRate), r.laborRate > LG), c('客単価', 'unit', yen(r.unit), false));
  }));
});
const attention = (d) => { const L = []; for (const r of d) { if (r.store === '全店' || r.store === 'ミルティーロ千歳' || r.store === 'ミルティーロ新町') continue;
  const name = r.store.replace('合計', '');
  if (r.diff < 0) L.push([-r.diff, r, 'diff', name + 'の売上', '予算ペースとの差', '−' + yen(-r.diff) + '円']);
  if (r.costRate > goal(r.store)) L.push([(r.costRate - goal(r.store)) * r.cost / r.costRate, r, 'costRate', name + 'の原価率', '目標 ' + pct(goal(r.store), 0), pct(r.costRate)]);
  if (r.laborRate > LG) L.push([(r.laborRate - LG) * r.labor / r.laborRate, r, 'laborRate', name + 'の人件費率', '目標 25%', pct(r.laborRate)]); }
  return L.sort((a, b) => b[0] - a[0]); };
dash.draw('attention', (el) => { const d = ready('kpi', el); if (!d) return; el.replaceChildren(...attention(d).slice(0, 6).map(([, r, k, t, n, v]) => h('li', {}, h('span', {}, t, h('span', { class: 'ed-note' }, n)), h('span', { ...mark('kpi', 'store=' + encodeURIComponent(r.store), k), class: 'ed-pill', 'data-ng': '1' }, v)))); });
dash.draw('attention-none', (el) => { const d = dash.data('kpi'); el.textContent = d.status === 'ok' && !attention(d.data).length ? '全店舗が目標の中に入っています。' : ''; });

// ---------- グラフ ----------
const chart = (el, D, { bars, key, target, fmt, label }) => {
  const W = Math.max(260, el.clientWidth), H = bars ? 290 : 220, m = { t: 18, r: bars ? 4 : 14, b: 28, l: bars ? 46 : 42 };
  const x = d3.scaleBand().domain(D.map((r) => r.day)).range([m.l, W - m.r]).padding(bars ? 0.3 : 0);
  const max = bars ? d3.max(D, (r) => Math.max(r.sales, r.budget)) || 1 : Math.min(1, Math.max(target * 1.6, d3.max(D, (r) => r[key]) || 0));
  const y = d3.scaleLinear().domain([0, max]).nice().range([H - m.b, m.t]);
  if (!bars && y.domain()[1] > 1) y.domain([0, 1]);
  const svg = d3.create('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', label);
  for (const t of y.ticks(bars ? 4 : 3)) { svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)'); svg.append('text').attr('class', 'ed-tick').attr('x', m.l - 6).attr('y', y(t) + 4).attr('text-anchor', 'end').text(bars ? (t / 1e4).toLocaleString('ja-JP') + '万' : Math.round(t * 100) + '%'); }
  const step = W < 420 ? 7 : W < 700 ? 5 : 3;
  for (const r of D) if (r.day === 1 || r.day % step === 0) svg.append('text').attr('class', 'ed-tick').attr('x', x(r.day) + x.bandwidth() / 2).attr('y', H - 8).attr('text-anchor', 'middle').text(r.day);
  if (bars) {
    svg.append('g').selectAll('rect').data(D.filter((r) => r.sales > 0)).join('rect').attr('x', (r) => x(r.day)).attr('width', x.bandwidth()).attr('y', (r) => y(r.sales)).attr('height', (r) => y(0) - y(r.sales)).attr('rx', Math.min(4, x.bandwidth() / 2)).style('fill', (r) => (r.budget && r.sales < r.budget ? 'var(--pale)' : 'var(--accent)'));
    svg.append('g').selectAll('line').data(D.filter((r) => r.budget > 0)).join('line').attr('x1', (r) => x(r.day) - x.step() * 0.21).attr('x2', (r) => x(r.day) + x.bandwidth() + x.step() * 0.21).attr('y1', (r) => y(r.budget)).attr('y2', (r) => y(r.budget)).style('stroke', 'var(--ink)').style('stroke-width', 2).style('stroke-linecap', 'round').style('opacity', 0.55);
  } else {
    const cx = (r) => x(r.day) + x.bandwidth() / 2, cy = (r) => y(Math.min(y.domain()[1], r[key]));
    if (target) { svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(target)).attr('y2', y(target)).style('stroke', 'var(--ink)').style('stroke-width', 2).style('stroke-dasharray', '5 5').style('opacity', 0.45); svg.append('text').attr('class', 'ed-tick').attr('x', W - m.r).attr('y', y(target) - 6).attr('text-anchor', 'end').text('目標 ' + Math.round(target * 100) + '%'); }
    const L = D.filter((r) => r[key] != null);
    if (L.length) svg.append('path').attr('d', d3.area().x(cx).y0(y(0)).y1(cy)(L)).style('fill', 'var(--accent)').style('opacity', 0.1);
    svg.append('path').attr('d', d3.line().x(cx).y(cy)(L)).style('fill', 'none').style('stroke', 'var(--accent)').style('stroke-width', 2.5).style('stroke-linejoin', 'round').style('stroke-linecap', 'round');
    const e = L[L.length - 1]; if (e) svg.append('circle').attr('cx', cx(e)).attr('cy', cy(e)).attr('r', 5).style('fill', 'var(--accent)').style('stroke', 'var(--card)').style('stroke-width', 2);
  }
  const box = h('div', {}), tip = h('div', { class: 'ed-tip' }); box.style.position = 'relative'; tip.hidden = true;
  svg.append('g').selectAll('rect').data(D).join('rect').attr('x', (r) => x(r.day) - (x.step() - x.bandwidth()) / 2).attr('width', x.step()).attr('y', 0).attr('height', H).style('fill', 'transparent')
    .on('pointerenter pointerdown', (ev, r) => { tip.replaceChildren(h('b', {}, r.day + '日'), ...fmt(r).map((t) => h('div', {}, t))); tip.hidden = false; const c = x(r.day) + x.bandwidth() / 2; tip.style.top = '4px'; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, c + (c > W / 2 ? -tip.offsetWidth - 10 : 10))) + 'px'; });
  box.append(svg.node(), tip); box.addEventListener('pointerleave', () => { tip.hidden = true; }); el.replaceChildren(box);
};
dash.draw('s-name', (el) => { el.textContent = P().store || '全店'; });
const my = (d) => d.filter((r) => r.store === (P().store || '全店'));
dash.draw('daily-chart', (el) => { const d = ready('daily', el); if (!d) return; const D = my(d);
  chart(el, D, { bars: true, label: '日ごとの売上と予算の棒グラフ', fmt: (r) => ['売上 ' + (r.sales ? yen(r.sales) + '円' : 'まだ'), '予算 ' + (r.budget ? yen(r.budget) + '円' : 'なし'), ...(r.sales ? ['客数 ' + yen(r.guests) + '人'] : [])] });
  const sw = (c, t, o) => { const i = h('i', {}); i.style.background = c; if (o) i.style.opacity = o; return h('span', {}, i, t); };
  el.append(h('div', { class: 'ed-key' }, sw('var(--accent)', '予算を達成した日'), sw('var(--pale)', '届かなかった日'), (() => { const e = sw('var(--ink)', 'その日の予算'); e.firstChild.style.height = '2px'; e.firstChild.style.opacity = 0.55; e.firstChild.style.verticalAlign = 'middle'; return e; })())); });
for (const [n, k, t] of [['cost', 'costRate', '原価率'], ['labor', 'laborRate', '人件費率']]) {
  dash.draw(n + '-chart', (el) => { const d = ready('daily', el); if (!d) return; const s = P().store || '全店'; chart(el, my(d), { key: k, target: s === '全店' && k === 'costRate' ? 0.35 : k === 'costRate' ? goal(s) : LG, label: t + 'の累計の折れ線グラフ', fmt: (r) => [t + ' ' + pct(r[k])] }); });
  dash.draw(n + '-now', (el) => { const d = dash.data('kpi'), v = d.status === 'ok' ? row(d.data, P().store || '全店')[k] : null, g = k === 'costRate' ? goal(P().store || '全店') : LG; el.textContent = pct(v); el.classList.toggle('ed-bad', v != null && v > g); el.classList.toggle('ed-ok', v != null && v <= g); });
}
const cell = (t, cls) => h('td', { class: cls }, t);
dash.draw('store-table', (el) => { const d = ready('kpi', el); if (!d) return; el.replaceChildren(...d.map((r) => h('tr', { 'data-key': encodeURIComponent(r.store) }, cell(r.store), cell(yen(r.actual)), cell(yen(r.budget)), cell(sgn(r.diff, yen), r.diff == null ? '' : r.diff < 0 ? 'ed-bad' : ''), cell(yen(r.landing)), cell(pct(r.yoy, 0)), cell(r.stars == null ? '—' : r.stars + '日'), cell(yen(r.guests)), cell(yen(r.unit))))); });
dash.draw('fl-table', (el) => { const d = ready('kpi', el); if (!d) return; el.replaceChildren(...d.map((r) => h('tr', { 'data-key': encodeURIComponent(r.store) }, cell(r.store), cell(pct(r.costRate), r.costRate == null ? '' : r.costRate > goal(r.store) ? 'ed-bad' : ''), cell(pct(r.laborRate), r.laborRate == null ? '' : r.laborRate > LG ? 'ed-bad' : ''), cell(yen(r.cost)), cell(yen(r.labor))))); });
dash.draw('sup-table', (el) => { const d = ready('suppliers', el); if (!d) return; el.replaceChildren(...(d.length ? d.map((r) => h('tr', {}, cell(r.name), cell(yen(r.amount)), cell(pct(r.share, 0)))) : [h('tr', {}, h('td', { colspan: 3 }, 'この月の仕入れはまだ入っていません'))])); });

// ---------- ABC ----------
dash.draw('abc-name', (el) => { el.textContent = P().store || '—'; });
dash.draw('abc-sum', (el) => { const d = ready('abc_rank', el); if (!d) return; if (!d.length) return el.replaceChildren(h('p', { class: 'ed-warn' }, 'この店舗の、この月の商品データはまだ入っていません。'));
  const q = P().by === 'qty', C = { A: 'var(--accent)', B: 'var(--pale)', C: 'var(--line)' };
  donut(el, ['A', 'B', 'C'].map((k) => { const R = d.filter((r) => r.rank === k); return { k: k + 'ランク', s: R.length + '品', v: R.reduce((a, r) => a + r.share, 0), t: q ? yen(R.reduce((a, r) => a + r.qty, 0)) + '個' : man(R.reduce((a, r) => a + r.sales, 0)) + '円', c: C[k] }; }), [q ? '出数' : '売上', q ? yen(d.reduce((a, r) => a + r.qty, 0)) : man(d.reduce((a, r) => a + r.sales, 0))], 'ランクごとの' + (q ? '出数' : '売上') + 'の割合'); });
dash.draw('abc-table', (el) => { const d = ready('abc_rank', el); if (!d) return; const k = P().rank, top = d.length ? d[0].share : 1; el.replaceChildren(...d.filter((r) => !k || r.rank === k).map((r) => { const b = h('span', { class: 'ed-share' }); b.style.width = Math.max(1, r.share / top * 64) + 'px'; return h('tr', {}, cell(r.no), h('td', { class: 'l' }, h('span', { class: 'ed-rank', 'data-r': r.rank }, r.rank)), cell(r.name, 'l wrap'), cell(yen(r.qty)), cell(yen(r.sales)), h('td', {}, b, pct(r.share))); })); });

// ---------- 経費 ----------
const groups = (d) => { const g = {}; for (const r of d) { const x = (g[r.group] = g[r.group] || { group: r.group, cur: 0, prev: 0, list: [] }); x.cur += r.cur; x.prev += r.prev; x.list.push(r); } const top = ['仕入れ', '人件費', '家賃', '水道光熱費']; return { sales: g['売上'] || { cur: 0, prev: 0 }, rest: Object.values(g).filter((x) => x.group !== '売上').sort((a, b) => (top.indexOf(a.group) >>> 0) - (top.indexOf(b.group) >>> 0) || b.cur - a.cur) }; };
dash.draw('exp-month', (el) => { el.textContent = jm(P().emonth || ymAdd(NOW, -1)); });
dash.onData(() => { if (tabNow !== 'keihi') return; const d = dash.data('expenses'); let no = false; if (d.status === 'ok') { const g = groups(d.data); no = g.sales.cur > 0 && !g.rest.some((x) => x.group === '人件費' && x.cur > 0); } document.querySelectorAll('#exp-nolabor').forEach((e) => { e.hidden = !no; }); });
dash.draw('hundred', (el) => {
  const d = ready('expenses', el); if (!d) return; const g = groups(d), S = g.sales.cur; if (!S) return el.replaceChildren(h('p', {}, 'この月の売上は、まだfreeeに入っていません。月が終わって登録が済むと表示されます。'));
  const main = ['仕入れ', '人件費', '家賃', '水道光熱費'], parts = main.map((k) => [k, (g.rest.find((x) => x.group === k) || {}).cur || 0]); parts.push(['その他', g.rest.filter((x) => !main.includes(x.group)).reduce((a, x) => a + x.cur, 0)]);
  const cost = parts.reduce((a, p) => a + p[1], 0), left = S - cost, y = (v) => (v / S * 100).toFixed(1);
  const L = parts.map(([k, v], i) => ({ k, v, t: '', p: y(v) + '円', c: PAL[i] })); if (left >= 0) L.push({ k: '残り', v: left, t: '', p: y(left) + '円', c: 'var(--good)' });
  const box = h('div', {}); donut(box, L, [left < 0 ? '赤字' : '残り', y(Math.abs(left)) + '円'], '売上100円の使いみち', left < 0 ? 'ed-bad' : '');
  el.replaceChildren(box,
    h('p', { class: 'ed-note', style: 'margin-top:12px;text-align:center' }, '売上 ' + yen(S) + '円　経費 ' + yen(cost) + '円　差し引き ' + sgn(left, yen) + '円'));
});
const openSet = new Set(['水道光熱費']);
dash.draw('exp-list', (el) => {
  const d = ready('expenses', el); if (!d) return; const g = groups(d); if (!g.rest.length) return el.replaceChildren(h('p', {}, 'この月の経費はまだ入っていません。'));
  const df = (v) => h('span', { class: v > 0 ? 'ed-bad' : v < 0 ? '' : '' }, v ? sgn(v, yen) : '同じ');
  el.replaceChildren(...g.rest.map((x) => { const e = h('details', { class: 'ed-exp', open: openSet.has(x.group) ? '' : null }, h('summary', {}, h('b', {}, x.group), h('b', {}, yen(x.cur)), df(x.cur - x.prev)), x.list.sort((a, b) => b.cur - a.cur).map((r) => h('div', { class: 'ed-sub' }, h('span', {}, r.name), h('span', {}, yen(r.cur)), df(r.diff)))); e.addEventListener('toggle', () => (e.open ? openSet.add(x.group) : openSet.delete(x.group))); return e; }));
});

// ---------- 議事録 ----------
const dates = (d) => [...new Set(d.map((r) => r.date))].sort((a, b) => new Date(b) - new Date(a));
dash.draw('mdate', (sel) => { const d = ready('minutes', sel); if (!d) return; const L = dates(d); sel.replaceChildren(...L.map((x) => new Option(x))); sel.value = L.includes(P().mdate) ? P().mdate : L[0] || ''; sel.onchange = () => dash.setParams({ mdate: sel.value }); });
dash.draw('minutes', (el) => { const d = ready('minutes', el); if (!d) return; const L = dates(d), day = L.includes(P().mdate) ? P().mdate : L[0], skip = /目的|理念/, top = /アクションサマリー/;
  const R = d.filter((r) => r.date === day && !skip.test(r.topic)); if (!R.length) return el.replaceChildren(h('p', {}, 'この会議の議事録はまだありません。'));
  el.replaceChildren(...R.filter((r) => top.test(r.topic)).concat(R.filter((r) => !top.test(r.topic))).map((r) => h('div', { class: 'ed-topic', 'data-top': top.test(r.topic) ? '1' : null }, h('h3', {}, top.test(r.topic) ? '決まったこと・やること' : r.topic), h('p', {}, r.text)))); });
