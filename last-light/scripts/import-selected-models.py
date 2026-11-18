"""Import the eight selected Sketchfab models without altering active game assets.

Use --from DIRECTORY with asuka.glb (or asuka.zip), rem.glb, etc.
Alternatively --download uses a locally configured SKETCHFAB_TOKEN. Never put
tokens in this script, command-line arguments, manifests, or source control.
"""
import argparse
import datetime
import hashlib
import io
import json
import os
from pathlib import Path
import struct
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
CATALOG = Path(__file__).with_name('selected-models.json')
MAX_BYTES = 512 * 1024 * 1024


def read_glb(blob):
    """Accept a GLB or a ZIP containing one self-contained GLB; never extract paths."""
    if zipfile.is_zipfile(io.BytesIO(blob)):
        with zipfile.ZipFile(io.BytesIO(blob)) as archive:
            models = [f for f in archive.infolist() if f.filename.lower().endswith('.glb')]
            if len(models) != 1:
                raise ValueError('ZIP must contain exactly one GLB; download the GLB format.')
            if models[0].file_size > MAX_BYTES:
                raise ValueError('Uncompressed GLB exceeds 512 MiB.')
            blob = archive.read(models[0])
    if len(blob) < 20 or len(blob) > MAX_BYTES:
        raise ValueError('Invalid GLB size.')
    magic, version, length = struct.unpack_from('<4sII', blob)
    if magic != b'glTF' or version != 2 or length != len(blob):
        raise ValueError('Expected an intact glTF 2 GLB file.')
    offset, chunks = 12, []
    while offset < length:
        if offset + 8 > length:
            raise ValueError('Truncated GLB chunk header.')
        size, kind = struct.unpack_from('<II', blob, offset)
        offset += 8
        if size % 4 or offset + size > length:
            raise ValueError('Invalid GLB chunk length.')
        chunks.append((kind, blob[offset:offset + size]))
        offset += size
    if not chunks or chunks[0][0] != 0x4E4F534A:
        raise ValueError('Missing GLB JSON chunk.')
    data = json.loads(chunks[0][1].decode('utf-8').rstrip(' \x00'))
    if data.get('asset', {}).get('version') != '2.0' or not data.get('meshes') or not data.get('scenes'):
        raise ValueError('Model must contain a glTF 2 scene and mesh.')
    for item in data.get('buffers', []) + data.get('images', []):
        uri = item.get('uri', '')
        if uri and not uri.startswith('data:'):
            raise ValueError('External texture/buffer dependency: export a self-contained GLB.')
    binary = next((value for kind, value in chunks if kind == 0x004E4942), b'')
    for buffer in data.get('buffers', []):
        if not buffer.get('uri') and buffer.get('byteLength', 0) > len(binary):
            raise ValueError('Embedded binary buffer is truncated.')
    nodes = data.get('nodes', [])
    summary = {
        'meshes': len(data['meshes']),
        'skins': len(data.get('skins', [])),
        'joints': [nodes[i].get('name', f'node-{i}')
                   for skin in data.get('skins', []) for i in skin.get('joints', [])],
        'animations': [a.get('name', f'animation-{i}') for i, a in enumerate(data.get('animations', []))],
        'materials': [m.get('name', '') for m in data.get('materials', [])],
        'textures': len(data.get('textures', [])),
        'extensionsRequired': data.get('extensionsRequired', []),
    }
    return blob, summary


def fetch(url, token=None):
    if urllib.parse.urlsplit(url).scheme != 'https':
        raise ValueError('Only HTTPS download URLs are accepted.')
    headers = {'User-Agent': 'Minghu-Model-Importer/1.0'}
    if token:
        if urllib.parse.urlsplit(url).netloc != 'api.sketchfab.com':
            raise ValueError('Credentials may only be sent to the Sketchfab API.')
        headers['Authorization'] = f'Token {token}'
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=120) as response:
            blob = response.read(MAX_BYTES + 1)
    except urllib.error.HTTPError as error:
        raise ValueError(f'Download returned HTTP {error.code}; check account access/login.') from None
    except urllib.error.URLError:
        raise ValueError('Download connection failed; check network access.') from None
    if len(blob) > MAX_BYTES:
        raise ValueError('Download exceeds 512 MiB.')
    return blob


def download(model, token):
    info = json.loads(fetch(f"https://api.sketchfab.com/v3/models/{model['uid']}/download", token))
    url = info.get('glb', {}).get('url')
    if not url:
        raise ValueError('Sketchfab did not provide a GLB download for this model.')
    # Signed CDN URLs stay in memory; do not save or print them.
    return fetch(url)


def atomic_write(path, contents):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, suffix='.tmp', delete=False) as handle:
            temporary = Path(handle.name)
            handle.write(contents)
        os.replace(temporary, path)
    finally:
        if temporary and temporary.exists():
            temporary.unlink()


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument('--from', dest='directory', type=Path, help='Folder containing the named GLB/ZIP files')
    source.add_argument('--download', action='store_true', help='Use SKETCHFAB_TOKEN from this process environment')
    parser.add_argument('--only', nargs='+', help='Import a subset of catalog IDs')
    parser.add_argument('--replace', action='store_true', help='Replace an already imported file with different bytes')
    parser.add_argument('--dry-run', action='store_true', help='Validate files without writing assets')
    args = parser.parse_args(argv)
    catalog = json.loads(CATALOG.read_text(encoding='utf-8'))
    models = catalog['models']
    if args.only:
        unknown = set(args.only) - {m['id'] for m in models}
        if unknown:
            parser.error('Unknown IDs: ' + ', '.join(sorted(unknown)))
        models = [m for m in models if m['id'] in args.only]
    if not args.directory and not args.download:
        for model in models:
            print(f"{model['id']:12} {model['name']} -> {model['filename']}\n  {model['url']}")
        return 0
    token = os.environ.get('SKETCHFAB_TOKEN', '') if args.download else ''
    if args.download and not token:
        parser.error('SKETCHFAB_TOKEN is not configured locally. Download GLB files in your browser and use --from instead.')
    destination = ROOT / 'public' / 'models' / 'selected'
    prepared, errors = [], []
    for model in models:
        try:
            if args.download:
                raw = download(model, token)
            else:
                paths = [args.directory / model['filename'], args.directory / f"{model['id']}.zip"]
                matches = [p for p in paths if p.is_file()]
                if len(matches) != 1:
                    raise ValueError(f"Supply exactly one of {model['filename']} / {model['id']}.zip.")
                if matches[0].stat().st_size > MAX_BYTES:
                    raise ValueError('Input exceeds 512 MiB.')
                raw = matches[0].read_bytes()
            blob, summary = read_glb(raw)
            target = destination / model['filename']
            if target.exists() and target.read_bytes() != blob and not args.replace:
                raise ValueError('Existing file differs; inspect it before using --replace.')
            entry = {**model, 'status': 'imported-awaiting-adaptation', 'bytes': len(blob),
                     'sha256': hashlib.sha256(blob).hexdigest(), 'inspection': summary}
            prepared.append((target, blob, entry))
            print(f"Validated {model['id']}: {len(blob) / 1048576:.1f} MiB, "
                  f"{summary['skins']} skins, {len(summary['animations'])} animations")
        except (ValueError, OSError, zipfile.BadZipFile, KeyError, IndexError, TypeError) as error:
            errors.append(f"{model['id']}: {error}")
    if errors:
        print('\n'.join(errors), file=sys.stderr)
        print('No model files were written. Use --only for a downloaded subset.', file=sys.stderr)
        return 1
    if args.dry_run:
        print('Validation complete; no files written.')
        return 0
    manifest_path = destination / 'manifest.json'
    existing = json.loads(manifest_path.read_text(encoding='utf-8')) if manifest_path.exists() else {'models': []}
    records = {m['id']: m for m in existing['models']}
    for target, blob, entry in prepared:
        atomic_write(target, blob)
        records[entry['id']] = entry
    manifest = {'updated': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                'status': 'imported-awaiting-adaptation', 'models': list(records.values())}
    atomic_write(manifest_path, (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode('utf-8'))
    print(f'Imported {len(prepared)} models into {destination}. Bone/grip adaptation and visual QA are still required.')
    return 0


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    sys.exit(main())
