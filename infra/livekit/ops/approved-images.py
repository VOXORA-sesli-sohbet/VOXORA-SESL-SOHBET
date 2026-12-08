"""Only exact, operator-approved image digests may enter an update."""
import json
import re
import sys
from pathlib import Path

images = json.loads(Path(sys.argv[1]).read_text())
repos = {'livekit': 'livekit/livekit-server', 'proxy': 'caddy'}
if not isinstance(images, dict) or not images or not images.keys() <= repos.keys():
    raise SystemExit('Approval document must contain livekit and/or proxy images.')

for service, image in images.items():
    pattern = re.escape(repos[service]) + r':[0-9A-Za-z_.-]+@sha256:[a-f0-9]{64}'
    if not isinstance(image, str) or not re.fullmatch(pattern, image):
        raise SystemExit(f'Invalid immutable image for {service}.')

previous = Path('runtime/approved-compose.json')
services = json.loads(previous.read_text())['services'] if previous.exists() else {}
services.update({service: {'image': image} for service, image in images.items()})
Path(sys.argv[2]).write_text(json.dumps({'services': services}, sort_keys=True) + '\n')
