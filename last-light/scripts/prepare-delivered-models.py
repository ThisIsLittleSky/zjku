"""Prepare the user-delivered models; preserve originals and embedded attribution."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import struct
import zipfile
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
FILES = {
    'm72': 'm72_law_rocket_launcher.glb',
    'thompson': 'thompson_submachine_gun.glb',
    'knife': 'combat_knife.glb',
    'butterfly': 'ps1_style_butterfly_knife.glb',
    'katana': 'dragon_katana_oni_koroshi.glb',
    'furina': 'genshin_impact_-_furina.glb',
    '2b': '2b_nier_automata.glb',
    'asuka': 'asuka-langley-evangelion-t-pose-3d-model.zip',
    'miku': 'hatsune_miku.glb',
}


def prepare(blob, limit):
    size = struct.unpack_from('<I', blob, 12)[0]
    data = json.loads(blob[20:20 + size])
    binary = blob[28 + size:]
    replacements = {}
    for image in data.get('images', []):
        view = data['bufferViews'][image['bufferView']]
        start = view.get('byteOffset', 0)
        original = binary[start:start + view['byteLength']]
        picture = Image.open(io.BytesIO(original))
        picture.thumbnail((limit, limit), Image.Resampling.LANCZOS)
        output = io.BytesIO()
        if 'A' not in picture.getbands():
            picture.convert('RGB').save(output, format='JPEG', quality=94, subsampling=0, optimize=True)
            image['mimeType'] = 'image/jpeg'
        else:
            picture.save(output, format='PNG', optimize=True)
            image['mimeType'] = 'image/png'
        replacements[image['bufferView']] = output.getvalue()
    packed = bytearray()
    for i, view in enumerate(data['bufferViews']):
        offset = view.get('byteOffset', 0)
        content = replacements.get(i, binary[offset:offset + view['byteLength']])
        packed.extend(b'\0' * (-len(packed) % 4))
        view['byteOffset'], view['byteLength'] = len(packed), len(content)
        packed.extend(content)
    data['buffers'][0]['byteLength'] = len(packed)
    packed.extend(b'\0' * (-len(packed) % 4))
    encoded = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    encoded += b' ' * (-len(encoded) % 4)
    result = struct.pack('<4sII', b'glTF', 2, 28 + len(encoded) + len(packed))
    result += struct.pack('<II', len(encoded), 0x4E4F534A) + encoded
    result += struct.pack('<II', len(packed), 0x004E4942) + packed
    return result, data


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('directory', type=Path)
    args = parser.parse_args()
    destination = ROOT / 'public/models/selected'
    destination.mkdir(parents=True, exist_ok=True)
    records = []
    for ident, filename in FILES.items():
        original = (args.directory / filename).read_bytes()
        if filename.endswith('.zip'):
            with zipfile.ZipFile(io.BytesIO(original)) as archive:
                choices = [f for f in archive.namelist() if f.lower().endswith('.glb')]
                if len(choices) != 1:
                    raise ValueError('Expected exactly one GLB in the Asuka ZIP')
                blob = archive.read(choices[0])
        else:
            blob = original
        limit = 2048 if ident in ['asuka', '2b', 'miku', 'furina'] else 1024
        output, data = prepare(blob, limit)
        attribution = data['asset'].get('extras', {})
        if ident == 'asuka':
            attribution = {
                'title': 'Asuka Langley (Evangelion) T-Pose 3D Model',
                'author': 'Alina Ricci',
                'source': 'https://sketchfab.com/3d-models/062cd48300004ad4b07174337276daec',
                'license': 'CC-BY-4.0',
                'note': 'Matched user-supplied ZIP name to platform listing; original GLB has no embedded attribution. Different model from the earlier CheRa A-Pose selection.'
            }
        (destination / f'{ident}.glb').write_bytes(output)
        records.append({'id': ident, 'file': f'{ident}.glb', 'sourceFile': filename,
                        'originalSha256': hashlib.sha256(original).hexdigest(),
                        'sha256': hashlib.sha256(output).hexdigest(), 'originalBytes': len(original),
                        'bytes': len(output), 'attribution': attribution,
                        'skins': len(data.get('skins', [])),
                        'animations': [a.get('name', '') for a in data.get('animations', [])],
                        'modifications': f'Textures resized to maximum {limit}px and recompressed; geometry preserved. Runtime scale, rig and grip adaptation.'})
        print(f'{ident}: {len(original) / 1048576:.2f} -> {len(output) / 1048576:.2f} MiB')
    (destination / 'manifest.json').write_text(json.dumps({'checked': '2026-11-18', 'models': records}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
