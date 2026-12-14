"""Serialize 3D Tiles bounding volumes and manifests."""

import json


def tile(bounds, error, filename=None, children=(), refine=None):
    x, y, z, east, north, up = bounds
    center = [(x + east) / 2, (y + north) / 2, (z + up) / 2]
    a, b, c = (center[0] - x, center[1] - y, center[2] - z)
    result = {'boundingVolume': {'box': [*center, a, 0, 0, 0, b, 0, 0, 0, c]},
              'geometricError': error}
    if filename:
        result['content'] = {'uri': filename}
    if children:
        result['children'] = list(children)
    if refine:
        result['refine'] = refine
    return result


def write_tileset(path, root, transform):
    output = {'asset': {'version': '1.1'}, 'geometricError': 120, 'root': {**root, 'transform': transform}}
    path.write_text(json.dumps(output, indent=2) + '\n', encoding='utf-8')
