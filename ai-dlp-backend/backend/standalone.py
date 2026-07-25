import os
import sys
import uvicorn
import logging
import multiprocessing
from backend.main import app
from backend.core.db import connect_db

# Configure logging for the standalone binary
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("shield-standalone")

def get_base_path():
    """Get the base path for assets, works for dev and PyInstaller."""
    if hasattr(sys, '_MEIPASS'):
        return sys._MEIPASS
    return os.path.abspath(".")

if __name__ == "__main__":
    # Workaround for multiprocessing in frozen apps
    multiprocessing.freeze_support()
    
    # Check for storage path override from Tauri
    storage_path = os.getenv("SHIELD_STORAGE_PATH")
    if storage_path:
        logger.info(f"Setting storage path to: {storage_path}")
        os.makedirs(storage_path, exist_ok=True)
        # The db.py will pick up the SHIELD_DB_PATH env var
        db_file = os.path.join(storage_path, "shield.db")
        os.environ["DATABASE_URL"] = f"file:{db_file}"
        os.environ["SHIELD_DB_PATH"] = db_file
    
    port = int(os.getenv("SHIELD_PORT", "8000"))
    host = os.getenv("SHIELD_HOST", "127.0.0.1")
    
    logger.info(f"Starting Shield Backend sidecar on {host}:{port}")
    
    # In a standalone binary, we want to ensure the DB is connected
    # and migrations are handled or at least the schema is applied.
    # Note: Prisma usually needs a 'prisma db push' or similar.
    # We will rely on the app's startup event.
    
    uvicorn.run(app, host=host, port=port, log_level="info")
