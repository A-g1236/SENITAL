import os
import logging
import asyncio
import json
from datetime import datetime
from prisma import Prisma

logger = logging.getLogger(__name__)

# Global Prisma client instance
db_path = os.getenv("SHIELD_DB_PATH")
if db_path:
    # Ensure absolute path for SQLite
    abs_path = os.path.abspath(db_path)
    logger.info(f"🔄 Overriding Database Path: {abs_path}")
    _real_db = Prisma(datasource={"url": f"file:{abs_path}"})
else:
    _real_db = Prisma()

db = _real_db

class MockCollection:
    def __init__(self, name):
        self.name = name
        self.records = {}
        
    async def find_first(self, where=None, **kwargs):
        if not where: return next(iter(self.records.values()), None)
        # Simple match for email/username/id
        for r in self.records.values():
            match = True
            for k, v in where.items():
                if not hasattr(r, k) or getattr(r, k) != v:
                    match = False; break
            if match: return r
        return None

    async def find_many(self, where=None, **kwargs):
        results = list(self.records.values())
        if not where: return results
        # Simple filter
        filtered = []
        for r in results:
            match = True
            for k, v in where.items():
                if not hasattr(r, k) or getattr(r, k) != v:
                    match = False; break
            if match: filtered.append(r)
        return filtered

    async def create(self, data, **kwargs):
        class MockObj:
            def __repr__(self): return str(self.__dict__)
            # Return None for any attribute that wasn't seeded explicitly,
            # so the live code that calls (e.g.) `user.status` or
            # `user.department` doesn't AttributeError when the real Prisma
            # schema's defaults aren't in scope.
            def __getattr__(self, name): return None
        obj = MockObj()
        # Sensible mock defaults for fields the schema would auto-fill.
        if self.name == "user":
            obj.status = "active"
            obj.mfaEnabled = False
            obj.lastLogin = None
        for k, v in data.items(): setattr(obj, k, v)
        obj.id = data.get("id") or f"mock-{self.name}-{len(self.records)}"
        obj.createdAt = datetime.now()
        obj.timestamp = datetime.now()
        self.records[obj.id] = obj
        return obj

    async def update(self, where=None, data=None, **kwargs):
        obj = await self.find_first(where=where)
        if not obj: return None
        for k, v in data.items(): setattr(obj, k, v)
        return obj

    async def delete(self, where=None, **kwargs):
        obj = await self.find_first(where=where)
        if obj: self.records.pop(obj.id, None)
        return obj

    async def delete_many(self, **kwargs):
        count = len(self.records)
        self.records = {}
        return count

class MockPrisma:
    def __init__(self):
        self.organization = MockCollection("org")
        self.user = MockCollection("user")
        self.incident = MockCollection("incident")
        self.usagerecord = MockCollection("usagerecord")
        self.passwordresettoken = MockCollection("token")
        self.invitation = MockCollection("invitation")
    def is_connected(self): return True
    async def connect(self): pass
    async def disconnect(self): pass

async def connect_db():
    global db
    if not _real_db.is_connected():
        try:
            logger.info("🛡️ Attempting Secure Production DB Connection...")
            # Set a very short timeout for connection check
            await asyncio.wait_for(_real_db.connect(), timeout=2.0)
            logger.info("✅ Database connected successfully.")
        except Exception as e:
            logger.warning(f"⚠️ Production DB Unreachable: {e}")
            logger.info("🚀 INITIALIZING STANDALONE DEMONSTRATION MODE...")
            db = MockPrisma()

async def disconnect_db():
    if _real_db.is_connected():
        await _real_db.disconnect()

async def get_db():
    return db
