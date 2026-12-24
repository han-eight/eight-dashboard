"""どの月の、どのデータを取るかの一覧（calls/*.json）を作る。"""
import json, glob, os, sys, calendar, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def ym_add(ym, k):
    y, m = map(int, ym.split('-')); i = y * 12 + m - 1 + k
    return f"{i // 12}-{i % 12 + 1:02d}"
def last(ym):
    y, m = map(int, ym.split('-')); return f"{ym}-{calendar.monthrange(y, m)[1]:02d}"
def month_vals(ym):
    return dict(month=ym, year=ym[:4], pyear=str(int(ym[:4]) - 1), m_start=ym + '-01', m_end=last(ym))
def exp_vals(ym):
    p = ym_add(ym, -1)
    return dict(emonth=ym, e_start=ym + '-01', e_end=last(ym), p_start=p + '-01', p_end=last(p))
def fill(o, p):
    if isinstance(o, str): return re.sub(r'\{\{(\w+)\}\}', lambda m: str(p[m.group(1)]), o)
    if isinstance(o, list): return [fill(x, p) for x in o]
    if isinstance(o, dict): return {k: fill(v, p) for k, v in o.items()}
    return o
def key(tool, args):
    return tool + '|' + json.dumps(args, ensure_ascii=False, sort_keys=True, separators=(',', ':'))

def plan(months, emonths):
    defs = {os.path.basename(f)[:-5]: json.load(open(f)) for f in sorted(glob.glob(os.path.join(ROOT, 'defs', '*.json'))) if not os.path.basename(f).startswith('_')}
    calls = {}
    for m in months:
        for em in emonths:
            p = {**month_vals(m), **exp_vals(em)}
            for i, d in defs.items():
                s = d['source']; a = fill(s['args'], p)
                calls.setdefault(key(s['tool'], a), dict(connector=s.get('connector') or {'get_values': 'Google Sheets', 'freee_api_get': 'freee', 'make_api_request_read': 'Square'}[s['tool']], tool=s['tool'], args=a))
    return defs, calls

def stable(v):
    """web/dash.js・tools/build.mjs の stable と同じ並べ方（データの名前に使う）"""
    if isinstance(v, list): return '[' + ','.join(stable(x) for x in v) + ']'
    if isinstance(v, dict): return '{' + ','.join(json.dumps(k, ensure_ascii=False) + ':' + stable(v[k]) for k in sorted(v)) + '}'
    return json.dumps(v, ensure_ascii=False)
def have(c):
    """公開済みのデータ（docs/d/）に、この呼び出しの分がすでにあるか"""
    import hashlib
    return os.path.exists(os.path.join(ROOT, 'docs', 'd', hashlib.sha256((c['tool'] + '|' + stable(c['args'])).encode()).hexdigest()[:24] + '.enc'))

def raw_name(tool, args):
    import hashlib
    return hashlib.sha1(json.dumps([tool, args], sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]

if __name__ == '__main__':
    import datetime, shutil
    if sys.argv[1] == '--daily':
        # 日本時間の「昨日」が入る月と、その前の月の経費だけを読み直す。去年のシートは一度取れていれば読み直さない
        d = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9) - datetime.timedelta(days=1)
        now = f"{d.year}-{d.month:02d}"; months, emonths = [now], [ym_add(now, -1)]
    else:
        months, emonths = sys.argv[1].split(','), sys.argv[2].split(',')
    defs, calls = plan(months, emonths)
    out = os.path.join(ROOT, 'calls'); shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
    groups = {}
    for c in calls.values():
        r = c['args'].get('range', '')
        if sys.argv[1] == '--daily' and '日商予実' + str(int(months[0][:4]) - 1) in r and (os.path.exists(os.path.join(ROOT, 'raw', raw_name(c['tool'], c['args']) + '.json')) or have(c)): continue
        g = 'freee' if c['connector'] == 'freee' else 'square' if c['connector'] == 'Square' else 'sheets_big' if '日商予実' in r else 'sheets_other'
        groups.setdefault(g, []).append(c)
    for g, L in groups.items():
        json.dump(L, open(os.path.join(out, g + '.json'), 'w'), ensure_ascii=False, indent=1)
        print(g, len(L))
