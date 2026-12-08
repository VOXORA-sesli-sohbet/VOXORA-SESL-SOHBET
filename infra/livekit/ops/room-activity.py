"""Read LiveKit's active participant count for the maintenance safety check."""
import base64
import hashlib
import hmac
import json
from pathlib import Path
import re
import time
from urllib.request import Request, urlopen

host = next(line.split('=', 1)[1] for line in Path('.env').read_text().splitlines()
            if line.startswith('VOXLIVE_SIGNAL_HOST='))
if not re.fullmatch(r'(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,63}', host):
    raise SystemExit('Invalid signaling hostname.')
credentials = json.loads(Path('runtime/signing-keys.json').read_text())


def encode(data):
    return base64.urlsafe_b64encode(data).decode().rstrip('=')


stamp = int(time.time())
claims = {'iss': credentials['apiKey'], 'sub': 'voxlive-operations',
          'nbf': stamp - 5, 'exp': stamp + 60, 'video': {'roomList': True}}
unsigned = encode(b'{"alg":"HS256","typ":"JWT"}') + '.' + encode(json.dumps(claims).encode())
signature = encode(hmac.new(credentials['secret'].encode(), unsigned.encode(), hashlib.sha256).digest())
request = Request(f'https://{host}/twirp/livekit.RoomService/ListRooms', data=b'{}',
                  headers={'Content-Type': 'application/json', 'Authorization': f'Bearer {unsigned}.{signature}'})
with urlopen(request, timeout=10) as response:
    result = json.loads(response.read(2 * 1024 * 1024))
rooms = result.get('rooms', [])
print(sum(int(room.get('numParticipants', 0)) for room in rooms))
