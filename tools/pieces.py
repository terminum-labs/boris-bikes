"""The pieces the map is loaded in, and which one a tool is working on: PIECE=east python tools/build_map.py ...
The centre is there from the start; every other piece is loaded as the rider comes near (src/pieces.js). Boxes are (south, west, north, east)."""
import json, os
AREAS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/outline.json')))   # centre: the first ride area; Chelsea and South Kensington; Pimlico. east: Whitechapel to Canary Wharf; Shoreditch and Bethnal Green
PIECE = os.environ.get('PIECE', 'centre'); BOXES = [tuple(b) for b in AREAS[PIECE]]
S, W, N, E = min(b[0] for b in BOXES), min(b[1] for b in BOXES), max(b[2] for b in BOXES), max(b[3] for b in BOXES)

def load(path):
    """a packed world file, as (head, {section: numbers})"""
    import base64, json, numpy as np
    T = dict(float32='f4', uint32='u4', int32='i4', uint16='u2', int16='i2', uint8='u1'); b = b''.join(base64.b64decode(q) for q in json.load(open(path))); n = int.from_bytes(b[4:8], 'little'); H = json.loads(b[8:8 + n])
    return H, {k: np.frombuffer(b, '<' + T[t], c, 8 + n + o) for k, (t, o, c) in H['sections'].items()}
