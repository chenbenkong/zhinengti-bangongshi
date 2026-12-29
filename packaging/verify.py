"""Check the built artifacts without accessing a real workspace or agent."""
import os
import json
import struct
import zipfile
import plistlib
import socket
import tempfile
import subprocess
import urllib.request
import time
from pathlib import Path

dist=Path(__file__).resolve().parents[1]/'dist'
version=json.loads((dist.parent/'package.json').read_text(encoding='utf-8'))['version']
for arch,cpu in [('arm64',0x0100000c),('x64',0x01000007)]:
    with zipfile.ZipFile(dist/('Slave-Your-Agents-darwin-'+arch+'.zip')) as z:
        assert not z.testzip()
        root='Slave Your Agents.app/Contents/'
        plist=plistlib.loads(z.read(root+'Info.plist'))
        assert plist['CFBundleShortVersionString']==json.loads(z.read(root+'Resources/package.json'))['version']==version
        launcher=root+'MacOS/'+plist['CFBundleExecutable']
        assert z.read(launcher).startswith(b'#!/bin/sh\n')
        for entry in (launcher,root+'Resources/node'):
            assert z.getinfo(entry).external_attr>>16 & 0o111 == 0o111
        with z.open(root+'Resources/node') as f:
            assert struct.unpack('<II',f.read(8))==(0xfeedfacf,cpu)
        for name in ['theme.css','manage.css','projects.js','desktop.mjs','server.mjs','native-wall.mjs','exe-games.mjs','workflow.mjs','company.js','director.js','premises.js','performance.js','node_modules/ws/wrapper.mjs','assets/office-people.bin']:
            assert root+'Resources/'+name in z.namelist()
        assert not any(n.endswith(('/operator.glb','/.env')) or '/studio/' in n for n in z.namelist())
        print('PASS macOS package structure:',arch)
if os.name!='nt':
    raise SystemExit(0)
with tempfile.TemporaryDirectory() as tmp:
    target=Path(tmp)/'Office test'
    result=subprocess.run([str(dist/'Slave-Your-Agents-win-x64-Setup.exe'),'--extract',str(target)],timeout=40)
    result.check_returncode()
    assert json.loads((target/'package.json').read_text(encoding='utf-8'))['version']==version
    for module in ['native-wall.mjs','exe-games.mjs','play-wall.mjs']:
        assert (target/module).read_bytes()==(dist.parent/module).read_bytes()
    assert not (target/'assets/operator.glb').exists()
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    url='http://127.0.0.1:'+str(port)
    env=dict(os.environ,LOCALAPPDATA=tmp,SYA_PORT=str(port),SYA_ACTIVITY='off')
    cmd=[str(target/'node.exe'),str(target/'desktop.mjs'),'--no-open']
    flags=subprocess.CREATE_NO_WINDOW
    child=subprocess.Popen(cmd,cwd=tmp,env=env,creationflags=flags)
    try:
        for _ in range(100):
            if child.poll()!=None:raise RuntimeError('Office startup failed')
            try:
                with urllib.request.urlopen(url,timeout=2) as r:
                    assert b'office.css' in r.read()
                break
            except OSError:time.sleep(.1)
        headers={'Sec-Fetch-Site':'same-origin','Origin':url}
        with urllib.request.urlopen(urllib.request.Request(url+'/diagnostics',headers=headers)) as r:
            info=json.load(r)
            assert info['app']=='slave-your-agents' and not info['activity']
        for name in ['theme.css','manage.css','projects.js','performance.js','welcome.js','three.module.js','three.core.js','assets/office-wardrobe.bin','manrope.woff2']:
            with urllib.request.urlopen(url+'/'+name) as r: assert r.read()
        subprocess.run(cmd,cwd=tmp,env=env,creationflags=flags,check=True,timeout=8)
        assert child.poll()==None
        print('PASS Windows setup extraction, offline startup, assets, diagnostics and second launch')
    finally:
        child.terminate()
        child.wait(timeout=5)
