"""Emit cloud-init for Ubuntu 24.04 on DigitalOcean or Oracle Cloud."""
import argparse
import base64
import json
from pathlib import Path
import re

parser = argparse.ArgumentParser()
parser.add_argument('--signal', required=True)
parser.add_argument('--turn', required=True)
parser.add_argument('--email', required=True)
parser.add_argument('--provider', choices=['digitalocean','oracle'], default='digitalocean')
args = parser.parse_args()

host = r'(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}'
if not all(re.fullmatch(host, value) for value in (args.signal, args.turn)) or args.signal == args.turn:
    parser.error('Set two different DNS hostnames, in lowercase.')
if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', args.email):
    parser.error('Set a valid contact address for certificate renewal.')

root = Path(__file__).resolve().parents[1]
base = '/opt/voxlive'
files = []


def add(path, data, mode='0644'):
    if isinstance(data, str):
        data = data.encode()
    entry = {'path': path, 'owner': 'root:root', 'permissions': mode}
    if args.provider == 'oracle':
        entry['content'] = data.decode()
    else:
        entry.update(encoding='b64', content=base64.b64encode(data).decode())
    files.append(entry)


for name in ('compose.yaml', 'Caddyfile', 'configure.py', 'ops/compose.ops.yaml', 'ops/Caddyfile',
             'ops/run', 'ops/approved-images.py', 'ops/health.py', 'ops/room-activity.py'):
    add(f'{base}/{name}', (root / name).read_bytes(), '0755' if name == 'ops/run' else '0644')
add('/etc/voxlive/owner-email', args.email + '\n', '0600')
add('/etc/ssh/sshd_config.d/10-voxlive-key-only.conf', 'PasswordAuthentication no\nKbdInteractiveAuthentication no\n')
add('/etc/apt/apt.conf.d/52-voxlive-reboot', 'Unattended-Upgrade::Automatic-Reboot "false";\n')

ip_source = 'curl --fail --silent --show-error --max-time 5 http://169.254.169.254/metadata/v1/interfaces/public/0/ipv4/address'
if args.provider == 'oracle':
    # OCI metadata lists the private VNIC IP. The public IPv4 becomes known through DNS.
    ip_source = f"getent ahostsv4 {args.signal} | awk '{{print $1}}' | sort -u"
    add('/etc/voxlive/oracle-arm64', 'oracle\n')

bootstrap = f'''#!/usr/bin/env bash
set -euo pipefail
cd {base}
umask 077
if [[ -f /etc/voxlive/oracle-arm64 && $(uname -m) != aarch64 ]]; then
  echo "Use Ampere A1 ARM64 for this Oracle installation." >&2; exit 1
fi
if [[ ! -s .env ]]; then
  ip=$({ip_source})
  if ! [[ "$ip" =~ ^[0-9.]+$ ]]; then echo "Waiting for one IPv4 DNS record." >&2; exit 1; fi
  python3 -c 'import ipaddress,sys; sys.exit(not ipaddress.IPv4Address(sys.argv[1]).is_global)' "$ip"
  if ! getent ahostsv4 {args.turn} | awk '{{print $1}}' | sort -u | grep -Fxq "$ip"; then exit 1; fi
  printf 'VOXLIVE_SIGNAL_HOST=%s\\nVOXLIVE_TURN_HOST=%s\\nVOXLIVE_PUBLIC_IPV4=%s\\n' \
    {args.signal} {args.turn} "$ip" > .env
fi
for name in {args.signal} {args.turn}; do
  ip=$(sed -n 's/^VOXLIVE_PUBLIC_IPV4=//p' .env)
  getent ahostsv4 "$name" | awk '{{print $1}}' | sort -u | grep -Fxq "$ip" || {{
    echo "Waiting for DNS: $name" >&2; exit 1;
  }}
done
exec ./ops/run start
'''
add(f'{base}/ops/bootstrap', bootstrap, '0755')
add('/etc/letsencrypt/renewal-hooks/deploy/voxlive-turn', f'#!/bin/sh\n[ -s {base}/runtime/tls/fullchain.pem ] || exit 0\nexec {base}/ops/run renew\n', '0755')
add('/etc/systemd/system/voxlive.service', f'''[Unit]
Description=VOXLIVE Media
Wants=network-online.target
After=network-online.target docker.service
Requires=docker.service
[Service]
Type=oneshot
ExecStart={base}/ops/bootstrap
RemainAfterExit=yes
Restart=on-failure
RestartSec=15min
TimeoutStartSec=10min
[Install]
WantedBy=multi-user.target
''')
for name, cadence in [('health','OnBootSec=2min\nOnUnitActiveSec=60s'),
                      ('backup','OnCalendar=*-*-* 03:15:00 UTC\nPersistent=true'),
                      ('update','OnCalendar=*-*-* 04:15:00 UTC\nPersistent=true')]:
    add(f'/etc/systemd/system/voxlive-{name}.service', f'''[Unit]
Description=VOXLIVE {name}
After=voxlive.service
Requires=voxlive.service
[Service]
Type=oneshot
TimeoutStartSec=20min
ExecStart={base}/ops/run {name}
''')
    add(f'/etc/systemd/system/voxlive-{name}.timer', f'''[Unit]
Description=VOXLIVE {name} schedule
[Timer]
{cadence}
[Install]
WantedBy=timers.target
''')

config = {
    'package_update': True,
    'packages': ['docker.io', 'docker-compose-v2', 'certbot', 'restic', 'curl', 'openssl', 'unattended-upgrades'],
    'ssh_pwauth': False,
    'write_files': files,
    'runcmd': [
        ['systemctl', 'daemon-reload'],
        ['systemctl', 'reload', 'ssh'],
        ['systemctl', 'enable', '--now', 'docker.service', 'certbot.timer', 'apt-daily-upgrade.timer'],
        ['systemctl', 'enable', '--now', '--no-block', 'voxlive.service', 'voxlive-health.timer',
         'voxlive-backup.timer', 'voxlive-update.timer'],
    ],
}
# YAML 1.2 accepts JSON. Compact output stays below the provider user-data limit.
print('#cloud-config')
print(json.dumps(config, ensure_ascii=True, separators=(',', ':')))
