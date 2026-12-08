"""Generate a single-node LiveKit configuration and retain the original signing keys."""
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import tempfile

ROOT = Path(__file__).resolve().parent
RUNTIME = ROOT / 'runtime'
HOST = re.compile(r'(?=.{4,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}')


def read_settings():
    settings = {}
    for line in (ROOT / '.env').read_text().splitlines():
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        key, separator, value = line.partition('=')
        if not separator or key not in ('VOXLIVE_SIGNAL_HOST', 'VOXLIVE_TURN_HOST', 'VOXLIVE_PUBLIC_IPV4', 'VOXLIVE_HEALTH_TOKEN'):
            raise SystemExit('Use the three settings in .env.example.')
        settings[key] = value.strip()
    signal, turn = (settings.get(key, '') for key in ('VOXLIVE_SIGNAL_HOST', 'VOXLIVE_TURN_HOST'))
    if not HOST.fullmatch(signal) or not HOST.fullmatch(turn):
        raise SystemExit('Set valid signaling and TURN DNS names in .env.')
    address = ipaddress.IPv4Address(settings.get('VOXLIVE_PUBLIC_IPV4', ''))
    if not address.is_global:
        raise SystemExit('Set the server public IPv4 address in .env.')
    return signal.lower(), turn.lower(), str(address)


def atomic_write(path, value):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False, mode='w') as handle:
        handle.write(value)
    os.replace(handle.name, path)


def main():
    os.umask(0o077)
    signal, turn, address = read_settings()
    (RUNTIME / 'tls').mkdir(parents=True, exist_ok=True)
    credentials = RUNTIME / 'signing-keys.json'
    if not credentials.exists():
        # Exclusive creation prevents parallel setup from rotating one another's keys.
        with credentials.open('x') as handle:
            json.dump({'apiKey': 'VL' + secrets.token_hex(12), 'secret': secrets.token_urlsafe(48)}, handle)
    keys = json.loads(credentials.read_text())
    # JSON is valid YAML and avoids interpolating data as YAML syntax.
    configuration = {
        'port': 7880,
        'rtc': {'tcp_port': 7881, 'udp_port': 7882, 'node_ip': address,
                'use_external_ip': False, 'stun_servers': [f'{turn}:3478']},
        'keys': {keys['apiKey']: keys['secret']},
        'turn': {'enabled': True, 'domain': turn, 'udp_port': 3478, 'tls_port': 5349,
                 'relay_range_start': 35000, 'relay_range_end': 35127,
                 'external_tls': False, 'cert_file': '/etc/voxlive/tls/fullchain.pem',
                 'key_file': '/etc/voxlive/tls/privkey.pem'},
    }
    atomic_write(RUNTIME / 'livekit.yaml', json.dumps(configuration, indent=2) + '\n')
    print(f'Signaling URL: wss://{signal}')
    print('Configuration and signing credentials are stored in runtime/.')


if __name__ == '__main__':
    main()
