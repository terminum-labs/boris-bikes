# Real places that dress the streets: which phone boxes are K2 or modern, royal cyphers, pubs, cafes, florists, newsagents, markets, plaques.
# With PIECE=east for that piece. From the root: python tools/extras.py [features.json] [out.json]
import json, sys
from pieces import PIECE
L = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'work/features.json')); p = lambda x: [round(x['lat'], 6), round(x['lon'], 6)]; o = {k: [] for k in ('k2', 'modern', 'edward', 'pub', 'cafe', 'florist', 'news', 'fruit', 'market', 'plaque', 'rank')}
for x in L:
    a, s = x.get('amenity'), x.get('shop')
    if a == 'telephone' or x.get('man_made') == 'telephone_box':
        b = x.get('booth') or ''
        if b == 'K2': o['k2'].append(p(x))
        elif b and b not in ('K6', 'K2'): o['modern'].append(p(x))
    if a == 'post_box' and x.get('royal_cypher') in ('EVIIR', 'EVII'): o['edward'].append(p(x))
    if a == 'pub': o['pub'].append(p(x))
    if a == 'cafe': o['cafe'].append(p(x))
    if s == 'florist': o['florist'].append(p(x))
    if s in ('newsagent', 'kiosk'): o['news'].append(p(x))
    if s in ('greengrocer', 'farm'): o['fruit'].append(p(x))
    if a == 'marketplace': o['market'].append(p(x))
    if a == 'taxi': o['rank'].append(p(x))
    if x.get('memorial') in ('plaque', 'blue_plaque') and x.get('name') and len(x['name']) < 40: o['plaque'].append(p(x) + [x['name'], (x.get('inscription') or '')[:170]])
json.dump(o, open(sys.argv[2] if len(sys.argv) > 2 else f"public/data/{'' if PIECE == 'centre' else PIECE + '/'}extras.json", 'w'), ensure_ascii=False, separators=(',', ':')); print({k: len(v) for k, v in o.items()})
