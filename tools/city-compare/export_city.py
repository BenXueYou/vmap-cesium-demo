"""Export the original Harbor Street fixture as glTF and 3D Tiles."""

import io
import json
import math
import random
import struct
from collections import defaultdict
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


OUTPUT = Path(__file__).resolve().parents[2] / 'public' / 'city-compare'
ORIGIN = [0, 0, 0]
ENU_TO_ECEF = [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 6378137, 0, 0, 1]
FACES = [
    ((0, -1, 0), (0, 1, 5, 4), (0, 2)),
    ((0, 1, 0), (3, 7, 6, 2), (0, 2)),
    ((-1, 0, 0), (0, 4, 7, 3), (1, 2)),
    ((1, 0, 0), (1, 2, 6, 5), (1, 2)),
    ((0, 0, 1), (4, 5, 6, 7), (0, 1)),
    ((0, 0, -1), (0, 3, 2, 1), (0, 1)),
]


def texture(kind):
    size = 256
    rng = random.Random(61)
    base = Image.new('RGB', (size, size))
    height = Image.new('L', base.size)
    palette = [(154, 85, 65), (172, 101, 77), (145, 78, 60), (187, 111, 84)]
    for y in range(size):
        for x in range(size):
            grain = rng.randrange(-8, 9)
            if kind == 'brick':
                row = y // 32
                column = (x + row % 2 * 64) % 256
                joint = min(column % 128, y % 32) < 4
                tone = (174, 151, 133) if joint else palette[(row * 3 + column // 128) % 4]
                relief = 65 if joint else 183
            else:
                tone = (144, 137, 125)
                relief = 132
            base.putpixel((x, y), tuple(channel + grain for channel in tone))
            height.putpixel((x, y), relief + grain)
    normals = Image.new('RGB', base.size)
    surface = Image.new('RGB', base.size)
    for y in range(size):
        for x in range(size):
            horizontal = (height.getpixel(((x - 1) % size, y)) - height.getpixel(((x + 1) % size, y))) / 255
            vertical = (height.getpixel((x, (y - 1) % size)) - height.getpixel((x, (y + 1) % size))) / 255
            length = math.sqrt(1 + horizontal ** 2 + vertical ** 2)
            normals.putpixel((x, y), tuple(round(127.5 * (1 + value / length))
                                           for value in (horizontal, vertical, 1)))
            surface.putpixel((x, y), (255, min(255, 204 + height.getpixel((x, y)) // 5), 0))
    return base, normals, surface


def sign_texture():
    image = Image.new('RGB', (768, 256), '#183a38')
    drawing = ImageDraw.Draw(image)
    drawing.rectangle((12, 12, 755, 243), outline='#ddba79', width=5)
    drawing.text((384, 100), 'HARBOR', fill='#fff1d4', font=ImageFont.load_default(111), anchor='mm')
    drawing.text((384, 192), 'COFFEE  /  01', fill='#ddba79', font=ImageFont.load_default(44), anchor='mm')
    return image


def material(color, metal=0, rough=0.8):
    return {'pbrMetallicRoughness': {'baseColorFactor': [*color, 1],
                                     'metallicFactor': metal, 'roughnessFactor': rough}}


def material_library():
    specs = {
        'brick': material((1, 1, 1)),
        'concrete': material((1, 1, 1)),
        'wet': material((0.48, 0.50, 0.51), rough=0.24),
        'glass': material((0.038, 0.14, 0.19), 0.38, 0.26),
        'metal': material((0.69, 0.44, 0.15), 0.7, 0.32),
        'sign': material((1, 1, 1), 0.08, 0.58),
        'trim': material((0.47, 0.38, 0.25)),
        'roof': material((0.15, 0.17, 0.16)),
        'road': material((0.12, 0.14, 0.14)),
        'line': material((0.85, 0.66, 0.28)),
        'paint': material((0.27, 0.40, 0.39)),
        'puddle': material((0.12, 0.22, 0.24), 0.2, 0.12),
    }
    for name, base, normal, roughness in [('brick', 0, 1, 2), ('concrete', 3, 4, 5), ('wet', 3, 4, 5)]:
        pbr = specs[name]['pbrMetallicRoughness']
        pbr['baseColorTexture'] = {'index': base}
        pbr['metallicRoughnessTexture'] = {'index': roughness}
        specs[name]['normalTexture'] = {'index': normal, 'scale': 0.7}
    specs['sign']['pbrMetallicRoughness']['baseColorTexture'] = {'index': 6}
    return specs


def box(name, x, y, z, width, depth, height, repeat=False):
    return name, (x, y, z, x + width, y + depth, z + height), repeat


def street(left, right, detailed):
    width = right - left
    parts = [
        box('road', left, -12, -0.12, width, 8.5, 0.12),
        box('concrete', left, -3.5, -0.10, width, 15.5, 0.25),
        box('trim', left, -3.52, 0.02, width, 0.22, 0.14),
        box('brick', left, 0, 4.05, width, 8, 5.6),
        box('trim', left, -0.16, 4.06, width, 0.19, 0.24),
        box('trim', left, -0.12, 9.4, width, 8.24, 0.27),
        box('roof', left + 0.1, 0.2, 9.66, width - 0.2, 7.5, 0.12),
        box('brick', left, 0.65, 0.15, width, 7.35, 3.92),
    ]
    if detailed:
        for start in range(left, right, 6):
            parts.extend([
                box('brick', start, 0, 0.15, 1.0, 0.65, 3.91),
                box('brick', start + 2.7, 0, 0.15, 0.38, 0.65, 3.91),
                box('brick', start + 5.4, 0, 0.15, 0.60, 0.65, 3.91),
                box('brick', start + 1, 0, 2.96, 4.4, 0.65, 1.10),
                box('glass', start + 1.07, 0.36, 0.34, 1.58, 0.12, 2.55),
                box('glass', start + 3.08, 0.05, 0.56, 2.32, 0.12, 2.38),
                box('concrete', start + 0.95, -0.57, 0.15, 1.84, 0.74, 0.11),
                box('concrete', start + 1.01, -0.25, 0.26, 1.71, 0.60, 0.09),
                box('metal', start + 2.52, 0.30, 1.34, 0.07, 0.10, 0.29),
            ])
            for offset in (1.03, 3.27):
                for sill in (5.04, 7.21):
                    x = start + offset
                    parts.extend([
                        box('trim', x - 0.08, -0.13, sill - 0.08, 1.47, 0.15, 1.55, True),
                        box('glass', x, -0.19, sill, 1.31, 0.14, 1.39, True),
                        box('metal', x + 0.63, -0.24, sill, 0.05, 0.05, 1.39, True),
                    ])
            parts.extend([
                box('line', start + 1.6, -8.1, 0.002, 2.4, 0.10, 0.008, True),
                box('roof', start + 4.4, -3.0, 0.15, 0.12, 0.12, 3.47, True),
                box('metal', start + 4.22, -3.13, 3.52, 0.48, 0.33, 0.13, True),
            ])
    else:
        parts.append(box('brick', left, 0, 0.15, width, 0.65, 3.93))
    if left <= -12 < right:
        parts.extend([
            box('metal', -11.27, -0.21, 2.99, 4.55, 0.22, 0.92),
            box('sign', -11.21, -0.23, 3.04, 4.43, 0.025, 0.82),
            box('wet', -10.4, -3.31, 0.151, 2.35, 1.29, 0.013),
            box('puddle', -10.04, -2.95, 0.165, 1.62, 0.60, 0.004),
        ])
    return parts


def district():
    rng = random.Random(446)
    parts = [box('paint', -122, -104, -0.53, 244, 256, 0.36)]
    for y in (-76, -53, 20, 44, 69, 94, 119):
        for x in range(-109, 108, 15):
            if y < 0 and abs(x) < 41:
                continue
            width = rng.uniform(7.5, 12)
            height = rng.uniform(7, 29) + (10 if y > 50 and abs(x) < 36 else 0)
            depth = rng.uniform(9, 16)
            parts.extend([
                box(rng.choice(['paint', 'trim', 'concrete', 'roof']), x, y, 0, width, depth, height),
                box('roof', x + 1, y + 2, height, width - 2, depth - 4, 0.49),
            ])
    return parts


def gltf_axis(point):
    east, north, up = point
    return east, up, -north


def face_data(name, bounds, face):
    left, south, bottom, right, north, top = bounds
    corners = [(left, south, bottom), (right, south, bottom), (right, north, bottom),
               (left, north, bottom), (left, south, top), (right, south, top),
               (right, north, top), (left, north, top)]
    normal, order, axes = face
    positions, normals, uv = [], [], []
    for i, vertex in enumerate(order):
        point = corners[vertex]
        positions.extend(gltf_axis(point))
        normals.extend(gltf_axis(normal))
        u, v = (point[axis] for axis in axes)
        if name == 'sign':
            uv.extend((float(i in (1, 2)), float(i < 2)))
        else:
            scale = 1.05 if name == 'brick' else 2
            uv.extend((u / scale, -v / scale))
    return positions, normals, uv


def export_glb(filename, parts, images, unbatched=False):
    library = material_library()
    groups = defaultdict(list)
    for index, (name, bounds, repeated) in enumerate(parts):
        key = (name, index if repeated and unbatched else -1)
        groups[key].append(bounds)
    blob = bytearray()
    document = {'asset': {'version': '2.0', 'generator': 'Harbor Street'},
                'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}],
                'meshes': [{'primitives': []}], 'accessors': [], 'bufferViews': [],
                'materials': [], 'images': [], 'textures': []}

    def buffer_view(data, target=None):
        blob.extend(b'\x00' * (-len(blob) % 4))
        view = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)}
        if target:
            view['target'] = target
        blob.extend(data)
        document['bufferViews'].append(view)
        return len(document['bufferViews']) - 1

    def accessor(values, dimension, indices=False, position=False):
        encoding, component, target = ('I', 5125, 34963) if indices else ('f', 5126, 34962)
        data = struct.pack(f'<{len(values)}{encoding}', *values)
        entry = {'bufferView': buffer_view(data, target), 'componentType': component,
                 'type': {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3'}[dimension],
                 'count': len(values) // dimension}
        if position:
            entry['min'] = [min(values[i::dimension]) for i in range(dimension)]
            entry['max'] = [max(values[i::dimension]) for i in range(dimension)]
        document['accessors'].append(entry)
        return len(document['accessors']) - 1

    material_indices = {}
    for (name, _), shapes in groups.items():
        if name not in material_indices:
            material_indices[name] = len(document['materials'])
            document['materials'].append({'name': name, **library[name]})
        positions, normals, uv, indices = [], [], [], []
        for bounds in shapes:
            for face in FACES:
                index = len(positions) // 3
                xyz, vectors, coordinates = face_data(name, bounds, face)
                positions.extend(xyz)
                normals.extend(vectors)
                uv.extend(coordinates)
                indices.extend(index + i for i in (0, 1, 2, 0, 2, 3))
        document['meshes'][0]['primitives'].append({
            'attributes': {'POSITION': accessor(positions, 3, position=True),
                           'NORMAL': accessor(normals, 3), 'TEXCOORD_0': accessor(uv, 2)},
            'indices': accessor(indices, 1, indices=True), 'material': material_indices[name],
        })
    for image in images:
        document['textures'].append({'source': len(document['images'])})
        document['images'].append({'bufferView': buffer_view(image), 'mimeType': 'image/png'})
    blob.extend(b'\x00' * (-len(blob) % 4))
    document['buffers'] = [{'byteLength': len(blob)}]
    header = json.dumps(document, separators=(',', ':')).encode()
    header += b' ' * (-len(header) % 4)
    data = (struct.pack('<4sII', b'glTF', 2, 28 + len(header) + len(blob))
            + struct.pack('<I4s', len(header), b'JSON') + header
            + struct.pack('<I4s', len(blob), b'BIN\x00') + blob)
    (OUTPUT / filename).write_bytes(data)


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


def tileset(filename, root):
    output = {'asset': {'version': '1.1'}, 'geometricError': 120, 'root': {**root, 'transform': ENU_TO_ECEF}}
    (OUTPUT / filename).write_text(json.dumps(output, indent=2) + '\n', encoding='utf-8')


def export():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    pixels = [*texture('brick'), *texture('concrete'), sign_texture()]
    images = []
    for image in pixels:
        buffer = io.BytesIO()
        image.save(buffer, format='PNG', optimize=True)
        images.append(buffer.getvalue())

    west, east = street(-18, 0, True), street(0, 18, True)
    coarse = street(-18, 18, False)
    export_glb('corner.glb', street(-18, -6, True), images)
    export_glb('west.glb', west, images)
    export_glb('east.glb', east, images)
    export_glb('west-unbatched.glb', west, images, unbatched=True)
    export_glb('east-unbatched.glb', east, images, unbatched=True)
    export_glb('coarse.glb', coarse, images)
    export_glb('district.glb', district(), images)

    street_bounds = (-18, -12.2, -0.2, 18, 12.2, 10)
    district_bounds = (-122, -104, -0.55, 122, 152, 43)
    for suffix in ('', '-unbatched'):
        details = [tile((x, -12.2, -0.2, y, 12.2, 10), 0, name + suffix + '.glb')
                   for x, y, name in [(-18, 0, 'west'), (0, 18, 'east')]]
        tileset('model' + suffix + '.json', tile(street_bounds, 8, children=details, refine='ADD'))
        if not suffix:
            branch = tile(street_bounds, 1.15, 'coarse.glb', details, 'REPLACE')
            tileset('tour.json', tile(district_bounds, 120, children=[
                tile(district_bounds, 0, 'district.glb'), branch,
            ], refine='ADD'))
            for detail in details:
                detail['content']['uri'] += '?detailDelay=3000'
            tileset('tour-delayed.json', tile(district_bounds, 120, children=[
                tile(district_bounds, 0, 'district.glb'), branch,
            ], refine='ADD'))
    (OUTPUT / 'manifest.json').write_text(json.dumps({
        'version': 'harbor-street-1',
        'origin': ORIGIN,
        'streetBounds': street_bounds,
        'glbAxes': ['east', 'up', '-north'],
    }, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    export()
