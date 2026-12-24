// Claude の画面で使っていた「dash」の代わり。暗号を解いたデータを、同じ形で画面のコードに渡す。
(() => {
  const S = { params: {}, loaders: {}, calcs: {}, draws: [], listeners: [], bundle: null, cache: new Map(), queued: false };
  const stable = (v) => Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v);
  const fill = (o, p) => typeof o === 'string' ? o.replace(/\{\{(\w+)\}\}/g, (_, k) => p[k] ?? '') : Array.isArray(o) ? o.map((x) => fill(x, p)) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fill(v, p)])) : o;
  const keyOf = (id, p) => { const d = S.bundle.defs[id]; if (!d) return null; const args = fill(d.args, p); return { args, key: d.tool + '|' + stable(args) }; };
  const source = (id) => {
    const k = keyOf(id, S.params); if (!k) return { status: 'error', message: 'データの定義がありません: ' + id };
    const ck = id + '|' + k.key; if (S.cache.has(ck)) return S.cache.get(ck);
    let r; const answer = S.bundle.answers[k.key];
    if (answer === undefined) r = { status: 'error', message: /日商予実/.test(k.args.range || '') ? 'Unable to parse range: ' + k.args.range : 'この期間のデータは入っていません' };
    else try { const out = S.loaders[id] ? S.loaders[id].fn({ answer, args: k.args }) : answer; r = { status: 'ok', data: out && out.rows ? out.rows : out }; } catch (e) { r = { status: 'error', message: String(e && e.message || e) }; }
    S.cache.set(ck, r); return r;
  };
  const data = (id) => {
    if (!S.bundle) return { status: 'loading' };
    const c = S.calcs[id]; if (!c) return source(id);
    const ck = 'calc|' + id + '|' + stable(S.params); if (S.cache.has(ck)) return S.cache.get(ck);
    const ins = c.inputs.map(data), bad = ins.find((x) => x.status !== 'ok'); let r;
    if (bad) r = { status: bad.status, message: bad.message };
    else try { r = { status: 'ok', data: c.fn(...ins.map((x) => x.data.map ? x.data.map((row) => (row && typeof row === 'object' ? { ...row } : row)) : x.data)) }; } catch (e) { r = { status: 'error', message: String(e && e.message || e) }; }
    S.cache.set(ck, r); return r;
  };
  const render = () => {
    S.queued = false;
    for (const f of S.listeners) try { f(); } catch (e) { console.error(e); }
    if (S.queued) return; // 途中で条件が変わったら、次の回でまとめて描く
    for (const [name, fn] of S.draws) document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => { try { fn(el); } catch (e) { console.error(name, e); } });
    prune();
  };
  const queue = () => { if (S.queued) return; S.queued = true; setTimeout(render, 0); };
  // 入っていない月は、選べる月の一覧から外す
  const last = (ym) => { const [y, m] = ym.split('-').map(Number); return ym + '-' + String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0'); };
  const prev = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); };
  const prune = () => {
    if (!S.bundle) return;
    const has = (id, p) => { const k = keyOf(id, { ...S.params, ...p }); return !!k && S.bundle.answers[k.key] !== undefined; };
    document.querySelectorAll('select[data-draw="emonth"] option').forEach((o) => { const pm = prev(o.value); if (!has('exp_cur', { e_start: o.value + '-01', e_end: last(o.value) }) || !has('exp_prev', { p_start: pm + '-01', p_end: last(pm) })) o.remove(); });
    document.querySelectorAll('select[data-draw="month"] option').forEach((o) => { if (!has('sales_nandaimon', { year: o.value.slice(0, 4) }) || !has('abc_square', { m_start: o.value + '-01', m_end: last(o.value) })) o.remove(); });
  };
  window.dash = {
    params: () => ({ ...S.params }),
    setParams: (p) => { let ch = false; for (const [k, v] of Object.entries(p)) if (S.params[k] !== v) { S.params[k] = v; ch = true; } if (ch) queue(); },
    loader: (id, o) => { S.loaders[id] = o; },
    calc: (id, o) => { S.calcs[id] = o; },
    draw: (name, fn) => { S.draws.push([name, fn]); queue(); },
    data, onData: (f) => { S.listeners.push(f); queue(); },
    setLink: (t) => { try { history.replaceState(null, '', '#' + t); } catch (e) {} },
    colors: () => ({}),
    _start: (bundle) => { S.bundle = bundle; S.cache.clear(); queue(); },
    _redraw: queue,
  };
  let w = 0;
  addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; queue(); } });
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('.ed-tab')) queue(); });
})();
