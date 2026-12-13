"""Check the committed source manifest without regenerating or changing files."""
import argparse
import hashlib
import json
from pathlib import Path

from build_source import selected_files


def check(source):
    source = Path(source)
    expected = [{'path': name.as_posix(), 'bytes': len(data),
                 'sha256': hashlib.sha256(data).hexdigest()}
                for name, data in selected_files(source)]
    try:
        actual = json.loads((source / 'SOURCE_MANIFEST.json').read_text(encoding='utf-8-sig'))
    except (OSError, ValueError):
        return False
    return actual == expected


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    if not check(args.source):
        parser.exit(1, 'SOURCE_MANIFEST.json is stale or invalid. Refresh it with '
                    'python tools/prepare_release.py --version <current VERSION>, '
                    'then commit it with the source changes.\n')
    print('Source manifest matches the allowlisted source.')
