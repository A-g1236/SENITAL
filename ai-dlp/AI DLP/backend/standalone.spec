# -*- mode: python ; coding: utf-8 -*-
import os
import sys
import platform
from PyInstaller.utils.hooks import collect_data_files, collect_submodules

block_cipher = None

# Paths
backend_dir = os.path.abspath(os.path.join(os.getcwd()))
datas = []
binaries = []

# --- MULTI-PLATFORM ENGINE SELECTION ---
def get_prisma_binary():
    # Attempt to find Prisma binary in common cache or node_modules
    possible_paths = [
        os.path.expanduser('~/.cache/prisma-python/binaries'),
        os.path.join(backend_dir, '..', 'frontend', 'node_modules', 'prisma'),
        os.path.join(backend_dir, 'node_modules', 'prisma'),
    ]
    
    # Platform-specific engine name
    if sys.platform == 'darwin':
        engine_name = 'query-engine-darwin-arm64' if platform.machine() == 'arm64' else 'query-engine-darwin'
    elif sys.platform == 'win32':
        engine_name = 'query-engine-windows.exe'
    else:
        engine_name = 'query-engine-debian-openssl-1.1.x' # Default linux sidecar

    # Search for the engine
    for p in possible_paths:
        if os.path.exists(p):
            for root, dirs, files in os.walk(p):
                if engine_name in files:
                    return os.path.join(root, engine_name)
    return None

prisma_bin = get_prisma_binary()
if prisma_bin:
    print(f"✅ Found Prisma Engine: {prisma_bin}")
    binaries.append((prisma_bin, '.'))
else:
    print("⚠️ Warning: Prisma engine not found during analysis.")

# --- DATAS ---
# Add BERT model if it exists locally
hf_cache = os.path.expanduser('~/.cache/huggingface/hub/models--dbmdz--bert-large-cased-finetuned-conll03-english')
if os.path.exists(hf_cache):
    datas.append((hf_cache, 'huggingface/hub/models--dbmdz--bert-large-cased-finetuned-conll03-english'))

datas += collect_data_files('prisma')
datas += collect_data_files('presidio_analyzer')
datas += collect_data_files('presidio_anonymizer')

# Bundle ONNX-converted NER cache if it has been pre-built (best-effort)
onnx_cache = os.path.join(backend_dir, 'models_cache', 'onnx')
if os.path.isdir(onnx_cache):
    print(f"✅ Bundling ONNX NER cache: {onnx_cache}")
    datas.append((onnx_cache, 'models_cache/onnx'))

# onnxruntime native libs (skipped silently if not installed)
try:
    datas += collect_data_files('onnxruntime')
except Exception:
    pass

hiddenimports = [
    'uvicorn.logging', 'uvicorn.loops', 'uvicorn.loops.auto',
    'uvicorn.protocols', 'uvicorn.protocols.http', 'uvicorn.protocols.http.auto',
    'uvicorn.protocols.websockets', 'uvicorn.protocols.websockets.auto',
    'uvicorn.lifespan', 'uvicorn.lifespan.on',
    'fastapi', 'prisma', 'litellm', 'presidio_analyzer', 'presidio_anonymizer',
    'bcrypt', 'jose', 'slowapi', 'passlib',
    # Crypto / vault
    'cryptography', 'cryptography.fernet', 'cryptography.hazmat.primitives.kdf.hkdf',
    'cryptography.hazmat.primitives.asymmetric.rsa',
    # Optional ONNX path — included if installed
    'onnxruntime', 'optimum', 'optimum.onnxruntime',
]

hiddenimports += collect_submodules('backend')

a = Analysis(
    ['standalone.py'],
    pathex=[backend_dir],
    binaries=binaries,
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
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None, # Auto-detect from host
    codesign_identity=None,
    entitlements_file=None,
)
