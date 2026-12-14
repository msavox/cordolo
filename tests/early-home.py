"""early-home.sh in a disposable TV filesystem: the copy of the System HOME host
in the folder of updated built-in apps, turned on, off and kept up at boot."""
import json, os, re, subprocess, tempfile
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
BASE = '/var/lib/webosbrew/rawin-launcher-home'
APP = '/media/developer/apps/usr/palm/applications/org.rawin.launcher'
AREA = '/media/system/apps/usr/palm/applications'
EARLY = AREA + '/com.webos.app.home'
FIRMWARE = '/usr/palm/applications/com.webos.app.home'


class TV:
    def __init__(self, native=True, area=True):
        self.tmp = tempfile.TemporaryDirectory(prefix='cordolo-early-')
        self.root = Path(self.tmp.name)
        self.env = dict(os.environ, TV_ROOT=str(self.root), PATH=str(self.root / 'bin') + ':' + os.environ['PATH'])
        for d in [BASE + '/native-app', APP, '/bin', '/proc', '/etc/palm', '/tmp']:
            self.p(d).mkdir(parents=True, exist_ok=True)
        self.put('/proc/uptime', '50.00 10.00')
        for name in ['main.qml', 'Panel.qml', 'Strings.js', 'icon.png']:
            self.put(APP + '/' + name, 'app')
            self.p(BASE + '/native-app/' + name).symlink_to(self.p(APP + '/' + name))
        self.put(BASE + '/native-app/Config.js', 'var nativeHome = true;\n')
        self.put(BASE + '/native-app/appinfo.json', json.dumps({'id': 'com.webos.app.home', 'version': '0.21.1', 'type': 'qml'}, indent=2))
        if native:
            self.put(BASE + '/native-home', '')
        paths = [{'typeByDir': 'system_builtin', 'path': '/usr/palm/applications'}]
        if area:
            self.p(AREA).mkdir(parents=True)
            paths.append({'typeByDir': 'system_updatable', 'path': str(self.p(AREA))})
        self.put('/etc/palm/sam-conf.json', json.dumps({'ApplicationPaths': paths}, indent=4))
        script = (ROOT / 'webos10/early-home.sh').read_text()
        script = re.sub(r'(?<![\w/])(?:/var/lib/|/media/developer/|/media/system/|/etc/palm/|/proc/|/tmp/)',
                        lambda m: str(self.root) + m[0], script)
        self.put(BASE + '/early-home.sh', script)
        # The app manager: Home's folder is what the file "home-folder" says.
        self.put('/bin/luna-send', '''#!/usr/bin/env python3
import os, json
from pathlib import Path
r = Path(os.environ['TV_ROOT'])
print(json.dumps({'returnValue': True, 'appInfo': {'folderPath': (r / 'home-folder').read_text().strip(), 'type': 'qml'}}))
''')
        self.put('/bin/id', '#!/bin/sh\necho 0\n')
        self.put('/bin/sync', '#!/bin/sh\n')
        for name in ['luna-send', 'id', 'sync']:
            self.p('/bin/' + name).chmod(0o755)
        self.sam(FIRMWARE)

    def p(self, path): return self.root / path.lstrip('/')
    def put(self, path, text):
        self.p(path).parent.mkdir(parents=True, exist_ok=True); self.p(path).write_text(text)
    def sam(self, folder): self.put('/home-folder', str(self.p(folder)) if folder == EARLY else folder)
    def run(self, *args):
        return subprocess.run(['sh', str(self.p(BASE + '/early-home.sh'))] + list(args), env=self.env, capture_output=True, text=True)
    def boot_log(self):
        f = self.p('/tmp/rawin-launcher-boot.log'); return f.read_text() if f.exists() else ''


count = 0
# On: the manifest with the high version, links to the installed files, the staged Config.js.
t = TV(); r = t.run('enable'); assert r.returncode == 0, r.stderr
info = json.loads(t.p(EARLY + '/appinfo.json').read_text()); assert info['version'] == '99.0.0' and info['type'] == 'qml', info
assert os.readlink(t.p(EARLY + '/main.qml')) == str(t.p(APP + '/main.qml'))
assert os.readlink(t.p(EARLY + '/Config.js')) == str(t.p(BASE + '/native-app/Config.js'))
assert t.p(BASE + '/early-home').exists() and t.p(EARLY + '/cordolo-early-home').exists()
assert 'next start' in r.stdout and t.run('active').returncode != 0; count += 1
# The app manager started with it: active, and said so in the boot log.
t.sam(EARLY); assert t.run('active').returncode == 0
assert t.run('boot').returncode == 0 and 'started with Cordolo as Home' in t.boot_log(); count += 1
# Off while it runs: the manifest is set aside, the files stay for the running Home.
r = t.run('disable'); assert r.returncode == 0 and 'Restart the TV' in r.stdout, r.stdout + r.stderr
assert not t.p(EARLY + '/appinfo.json').exists() and t.p(EARLY + '/main.qml').is_symlink() and not t.p(BASE + '/early-home').exists(); count += 1
# The next start reads LG's Home again; the boot hook removes what was left.
t.sam(FIRMWARE); assert t.run('boot').returncode == 0 and not t.p(EARLY).exists(), t.boot_log(); count += 1
# Turned off before any restart: nothing runs from it, removed at once.
t = TV(); t.run('enable'); r = t.run('disable'); assert r.returncode == 0 and not t.p(EARLY).exists(); count += 1
# The boot hook brings the copy back after it was lost, and follows a new version.
t = TV(); t.run('enable'); t.p(EARLY + '/Panel.qml').unlink(); t.p(EARLY + '/appinfo.json').unlink()
t.put(BASE + '/native-app/appinfo.json', json.dumps({'id': 'com.webos.app.home', 'version': '0.22.0', 'vendor': 'rawin'}, indent=2))
assert t.run('boot').returncode == 0 and t.p(EARLY + '/Panel.qml').is_symlink()
info = json.loads(t.p(EARLY + '/appinfo.json').read_text()); assert info['version'] == '99.0.0' and info['vendor'] == 'rawin'
assert 'did not start with it' in t.boot_log(); count += 1
# System HOME left while the copy is there: the boot hook takes it away.
t = TV(); t.run('enable'); t.p(BASE + '/native-home').unlink(); t.run('boot')
assert not t.p(EARLY).exists() and not t.p(BASE + '/early-home').exists(); count += 1
# Refusals: not System HOME, no folder for updated apps, somebody else's Home there.
t = TV(native=False); r = t.run('enable'); assert r.returncode != 0 and 'System HOME' in r.stderr and not t.p(EARLY).exists(); count += 1
t = TV(area=False); r = t.run('enable'); assert r.returncode != 0 and 'no folder' in r.stderr; count += 1
t = TV(); t.put(EARLY + '/appinfo.json', '{"id":"com.webos.app.home","version":"3.0.0"}')
r = t.run('enable'); assert r.returncode != 0 and 'not Cordolo' in r.stderr
assert json.loads(t.p(EARLY + '/appinfo.json').read_text())['version'] == '3.0.0'
r = t.run('disable'); assert r.returncode != 0 and t.p(EARLY + '/appinfo.json').exists()
t.run('boot'); assert t.p(EARLY + '/appinfo.json').exists(); count += 1
print('early home: %d checks passed' % count)
