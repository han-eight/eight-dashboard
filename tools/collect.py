"""Claude の作業記録（jsonl）から、つないだ先の返事を取り出して raw/ に置く。
使い方: python3 -I tools/collect.py 記録1.jsonl 記録2.jsonl ...
"""
import json, os, sys, hashlib
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = ('get_values', 'freee_api_get', 'make_api_request_read')

def text_of(c):
    return c if isinstance(c, str) else ''.join(y.get('text', '') for y in c if isinstance(y, dict))

def main(paths):
    out = os.path.join(ROOT, 'raw'); os.makedirs(out, exist_ok=True); n = bad = 0
    want = None
    if paths and paths[0] == '--recent':
        # 直近 N 分に動いた作業記録をすべて見て、calls/ に並んだ呼び出しの返事だけを拾う
        import glob, time
        lim = time.time() - int(paths[1]) * 60
        paths = sorted((p for p in glob.glob(os.path.expanduser('~/.claude/projects/**/*.jsonl'), recursive=True) if os.path.getmtime(p) >= lim), key=os.path.getmtime)
        want = set()
        for f in glob.glob(os.path.join(ROOT, 'calls', '*.json')):
            for c in json.load(open(f)): want.add(json.dumps([c['tool'], c['args']], sort_keys=True, ensure_ascii=False))
    got = set()
    for p in paths:
        uses, res = {}, {}
        for l in open(p):
            try: d = json.loads(l)
            except Exception: continue
            c = (d.get('message') or {}).get('content')
            if not isinstance(c, list): continue
            for x in c:
                if not isinstance(x, dict): continue
                if x.get('type') == 'tool_use':
                    t = next((k for k in TOOLS if x['name'].endswith('__' + k)), None)
                    if t: uses[x['id']] = (t, x['input'])
                elif x.get('type') == 'tool_result': res[x['tool_use_id']] = text_of(x.get('content'))
        big = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(p))) if os.path.basename(os.path.dirname(os.path.abspath(p))) == 'subagents' else os.path.splitext(os.path.abspath(p))[0], 'tool-results')
        for i, (tool, args) in uses.items():
            t = res.get(i, ''); f = os.path.join(big, i + '.txt')
            if os.path.exists(f): t = open(f).read()
            try: ans = json.loads(t[t.index('{'):t.rindex('}') + 1])
            except Exception:
                if want is not None and json.dumps([tool, {k: v for k, v in args.items() if k != 'characterization'}], sort_keys=True, ensure_ascii=False) not in want: continue
                bad += 1; print('読めない返事:', tool, json.dumps(args, ensure_ascii=False)[:100], '|', t[:120].replace('\n', ' ')); continue
            args = {k: v for k, v in args.items() if k != 'characterization'}
            if isinstance(args.get('query'), str): args['query'] = json.loads(args['query'])
            sig = json.dumps([tool, args], sort_keys=True, ensure_ascii=False)
            if want is not None:
                if sig not in want: continue
                got.add(sig)
            name = hashlib.sha1(json.dumps([tool, args], sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]
            json.dump(dict(tool=tool, args=args, at=__import__('datetime').datetime.now(__import__('datetime').timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), answer=ans), open(os.path.join(out, name + '.json'), 'w'), ensure_ascii=False); n += 1
    print('取り出した件数', n, '読めなかった件数', bad)
    if want is not None:
        print('読む予定', len(want), '件のうち', len(got), '件が取れました')
        if len(got) * 2 < len(want): sys.exit('取れた件数が半分に届かないので、公開は行いません')

if __name__ == '__main__': main(sys.argv[1:])
