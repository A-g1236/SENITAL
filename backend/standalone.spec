# -*- mode: python ; coding: utf-8 -*-
import os
import sys
from PyInstaller.utils.hooks import collect_data_files, collect_submodules

block_cipher = None

# Paths
backend_dir = os.path.abspath(os.path.join(os.getcwd(), '..'))
hf_cache = os.path.expanduser('~/.cache/huggingface/hub/models--dbmdz--bert-large-cased-finetuned-conll03-english')
prisma_engine = os.path.expanduser('~/.cache/prisma-python/binaries/5.17.0/393aa359c9ad4a4bb28630fb5613f9c281cde053/node_modules/prisma/query-engine-darwin-arm64')

datas = [
    (hf_cache, 'huggingface/hub/models--dbmdz--bert-large-cased-finetuned-conll03-english'),
]

binaries = [
    (prisma_engine, '.'),
]

# Collect prisma binaries if we can find them
# We will use a fallback or assume they are in the site-packages
datas += collect_data_files('prisma')
datas += collect_data_files('presidio_analyzer')
datas += collect_data_files('presidio_anonymizer')

hiddenimports = [
    'uvicorn.logging',
    'uvicorn.loops',
    'uvicorn.loops.auto',
    'uvicorn.protocols',
    'uvicorn.protocols.http',
    'uvicorn.protocols.http.auto',
    'uvicorn.protocols.websockets',
    'uvicorn.protocols.websockets.auto',
    'uvicorn.lifespan',
    'uvicorn.lifespan.on',
    'fastapi',
    'prisma',
    'litellm',
    'presidio_analyzer',
    'presidio_anonymizer',
]

# Add submodules
hiddenimports += collect_submodules('backend')

a = Analysis(
    ['standalone.py'],
    pathex=[backend_dir],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='shield-backend',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch='arm64',
    codesign_identity=None,
    entitlements_file=None,
)
