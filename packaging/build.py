"""Build offline user installs. Run after npm ci --ignore-scripts."""
import argparse
import hashlib
import json
import os
import plistlib
import subprocess
import tarfile
import tempfile
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
VERSION = '24.24.0'
HASHES = {
    'win-x64': '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc',
    'darwin-arm64': 'a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14',
    'darwin-x64': '584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272',
}

def checksum(path):
    with path.open('rb') as f:
        h = hashlib.sha256()
        for data in iter(lambda: f.read(1 << 20), b''):
            h.update(data)
        return h.hexdigest()

def runtime(platform, cache):
    name = 'node-v' + VERSION + '-' + platform
    mac = platform.startswith('darwin')
    path = cache / (name + ('.tar.gz' if mac else '.zip'))
    if not path.exists():
        cache.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve('https://nodejs.org/dist/v' + VERSION + '/' + path.name, path)
    if checksum(path) != HASHES[platform]:
        raise ValueError('Node checksum failed for ' + str(path))
    if mac:
        with tarfile.open(path) as f:
            return f.extractfile(name+'/bin/node').read(), f.extractfile(name+'/LICENSE').read()
    with zipfile.ZipFile(path) as f:
        return f.read(name+'/node.exe'), f.read(name+'/LICENSE')

def payload():
    # Do not ship working directories, .env, local previews or optional private assets.
    files = '''theme.css projects.js projects.css operations.mjs delivery.mjs boot.js manage.html manage.css manage.js system.css system.js saves.js
        control.mjs meter.mjs meter.ps1 tray.ps1 remote.mjs updates.mjs index.html office.css package.json LICENSE SCENE-CREDITS.md media.ps1
        room.js performance.js welcome.js studio-tools.js hands.js keyboards.js wardrobe.js rig.js task-panel.js personnel.js company.js director.js premises.js immersion.js firearms.js
        acp-bridge.mjs acp.mjs activity.mjs codex-link.mjs conversation.mjs desktop-codex.mjs
        editor-links.mjs external.mjs live-claude.mjs live-opencode.mjs live.mjs local-links.mjs
        local-socket.mjs media.mjs outputs.mjs play-wall.mjs native-wall.mjs exe-games.mjs providers.mjs server.mjs sessions.mjs workflow.mjs
        shared-codex.mjs work-records.mjs work-signals.mjs'''.split()
    assets = '''driver.glb driver.jpg driverBrow.jpg driverEye.jpg driverHair.jpg driverIris.jpg driverNormal.jpg
        herringbone_parquetDiffuse.jpg herringbone_parquetnor_gl.jpg left.glb right.glb manhattan.jpg motion.json
        office-people-CREDITS.txt office-people.bin office-wardrobe.bin terrazzo_tilesDiffuse.jpg terrazzo_tilesnor_gl.jpg
        view117.jpg view119.jpg view28.jpg view70.jpg view81.jpg view9.jpg webxr-LICENSE.md
        white_oak_veneerDiffuse.jpg white_oak_veneernor_gl.jpg'''.split()
    files.extend('assets/'+n for n in assets)
    files.extend('node_modules/three/'+n for n in ['LICENSE','build/three.module.js','build/three.core.js',
        'examples/jsm/utils/SkeletonUtils.js','examples/jsm/utils/BufferGeometryUtils.js',
        'examples/jsm/objects/Reflector.js','examples/jsm/loaders/GLTFLoader.js'])
    for font in ['manrope','fraunces']:
        base='node_modules/@fontsource-variable/'+font+'/'
        files.extend([base+'LICENSE',base+'files/'+font+'-latin-wght-normal.woff2'])
    files.extend('node_modules/ws/'+n for n in ['index.js','LICENSE','package.json','wrapper.mjs'])
    files.extend(p.relative_to(ROOT).as_posix() for p in (ROOT/'node_modules/ws/lib').glob('*.js'))
    files.extend(['node_modules/diff/package.json','node_modules/diff/LICENSE'])
    files.extend(p.relative_to(ROOT).as_posix() for p in (ROOT/'node_modules/diff/libesm').rglob('*') if p.suffix in ('.js','.json'))
    files.extend(['node_modules/node-forge/package.json','node_modules/node-forge/LICENSE',
                  'node_modules/qrcode-generator/dist/qrcode.mjs','node_modules/qrcode-generator/README.md'])
    files.extend(p.relative_to(ROOT).as_posix() for p in (ROOT/'node_modules/node-forge/lib').glob('*.js'))
    result = {name:(ROOT/name).read_bytes() for name in sorted(files)}
    result['desktop.mjs']=(ROOT/'packaging/desktop.mjs').read_bytes()
    return result

def put(z, name, data, executable=False):
    item=zipfile.ZipInfo(name)
    item.create_system=3
    item.external_attr=(0o100755 if executable else 0o100644)<<16
    z.writestr(item,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=3)

def build(platform,cache,files):
    node,license_text=runtime(platform,cache)
    mac=platform.startswith('darwin')
    output=DIST/('Slave-Your-Agents-'+platform+('.zip' if mac else '-Setup.exe'))
    with tempfile.TemporaryDirectory() as tmp:
        archive=output if mac else Path(tmp)/'office.zip'
        base='Slave Your Agents.app/Contents/' if mac else ''
        data=base+'Resources/' if mac else ''
        with zipfile.ZipFile(archive,'w') as z:
            if mac:
                info=dict(CFBundleIdentifier='io.github.jimmylu69.slave-your-agents',CFBundleName='Slave Your Agents',
                          CFBundleExecutable='Office',CFBundlePackageType='APPL',CFBundleVersion='4',
                          CFBundleShortVersionString=json.loads(files['package.json'])['version'],LSMinimumSystemVersion='13.5',LSUIElement=True)
                put(z,base+'Info.plist',plistlib.dumps(info))
                put(z,base+'MacOS/Office',(ROOT/'packaging/mac-launch').read_bytes().replace(b'\r\n',b'\n'),True)
            for name,content in files.items():
                put(z,data+name,content)
            put(z,data+'NODE-LICENSE',license_text)
            put(z,data+('node' if mac else 'node.exe'),node,True)
        if not mac:
            src=Path(tmp)/'Setup.cs'
            src.write_text((ROOT/'packaging/Setup.cs').read_text().replace('RELEASE_ID',checksum(archive)[:16]))
            csc=Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
            subprocess.run([str(csc),'/nologo','/target:winexe','/platform:x64','/optimize+',
                            '/reference:System.IO.Compression.dll','/reference:System.IO.Compression.FileSystem.dll',
                            '/reference:Microsoft.CSharp.dll','/out:'+str(output),'/resource:'+str(archive)+',payload',str(src)],check=True)
    print(output,output.stat().st_size,flush=True)
    return output

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--cache',type=Path,default=DIST/'cache')
    parser.add_argument('--target',choices=HASHES,action='append')
    args=parser.parse_args()
    DIST.mkdir(exist_ok=True)
    content=payload()
    artifacts=[build(p,args.cache,content) for p in (args.target or list(HASHES))]
    (DIST/'SHA256SUMS.txt').write_text(''.join(checksum(f)+'  '+f.name+'\n' for f in artifacts))
