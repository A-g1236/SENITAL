import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    PORT: int = int(os.getenv("PORT", os.getenv("SENTINEL_PORT", "8000")))
    HOST: str = os.getenv("HOST", "0.0.0.0")
    
    ALLOWED_ORIGINS: str = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
    
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./sentinel_aidlp.db")
    
    JWT_SECRET: str = os.getenv("JWT_SECRET", "super-secret-jwt-key-change-this-in-production-2026!")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "480"))
    
    X_SENTINEL_AGENT_KEY: str = os.getenv("X_SENTINEL_AGENT_KEY", "sentinel-agent-secret-key-2026")
    VAULT_MASTER_KEY: str = os.getenv("VAULT_MASTER_KEY", "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff")
    
    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()
