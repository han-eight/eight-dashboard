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
    defs = {os.path.basename(f)[:-5]: json.load(open(f)) for f in sorted(glob.glob(os.path.join(ROOT, 'defs', '*.json')))}
    calls = {}
    for m in months:
        for em in emonths:
            p = {**month_vals(m), **exp_vals(em)}
            for i, d in defs.items():
                s = d['source']; a = fill(s['args'], p)
                calls.setdefault(key(s['tool'], a), dict(connector=s['connector'], tool=s['tool'], args=a))
    return defs, calls

if __name__ == '__main__':
    months, emonths = sys.argv[1].split(','), sys.argv[2].split(',')
    defs, calls = plan(months, emonths)
    groups = {}
    for c in calls.values():
        r = c['args'].get('range', '')
        g = 'freee' if c['connector'] == 'freee' else 'square' if c['connector'] == 'Square' else 'sheets_big' if '日商予実' in r else 'sheets_other'
        groups.setdefault(g, []).append(c)
    for g, L in groups.items():
        json.dump(L, open(os.path.join(ROOT, 'calls', g + '.json'), 'w'), ensure_ascii=False, indent=1)
        print(g, len(L))
