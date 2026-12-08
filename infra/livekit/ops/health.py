"""Expose bounded operating metrics without addresses, account data, or credentials."""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shutil
import tempfile

directory = Path('runtime/health')
disk = shutil.disk_usage(directory)
mem = {}
for line in Path('/proc/meminfo').read_text().splitlines():
    name, _, value = line.partition(':')
    if name in ('MemTotal', 'MemAvailable'):
        mem[name] = int(value.split()[0])
running = set(os.environ['VOXLIVE_SERVICES'].splitlines())
backup = Path('runtime/last-backup')
stamp = backup.read_text().strip() if backup.exists() else None
metrics = {
    'updatedAt': datetime.now(timezone.utc).isoformat(),
    'livekit': 'livekit' in running,
    'proxy': 'proxy' in running,
    'memoryPercent': round(100 * (1 - mem['MemAvailable'] / mem['MemTotal']), 1),
    'diskPercent': round(100 * disk.used / disk.total, 1),
    'load1': round(os.getloadavg()[0], 2),
    'lastBackup': int(stamp) if stamp and stamp.isdecimal() else None,
}
with tempfile.NamedTemporaryFile(dir=directory, mode='w', delete=False) as temporary:
    json.dump(metrics, temporary)
    name = temporary.name
os.chmod(name, 0o644)
os.replace(name, directory / 'health.json')
