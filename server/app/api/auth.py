from fastapi import APIRouter, Depends, HTTPException, Response, Request
from sqlalchemy.orm import Session
from datetime import timedelta

from app.core.db import get_db
from app.core.security import hash_password, verify_password, create_jwt_token, get_current_user
from app.models.entities import User, Tenant
from app.models.schemas import LoginRequest, TokenResponse, UserCreate

router = APIRouter(tags=["Auth"])

@router.post("/api/login", response_model=TokenResponse)
@router.post("/api/sentinel/auth/login", response_model=TokenResponse)
async def login(login_req: LoginRequest, response: Response, db: Session = Depends(get_db)):
    email_or_user = login_req.username.lower()
    
    user = db.query(User).filter((User.email == email_or_user) | (User.username == email_or_user)).first()
    if not user or not user.password_hash:
        raise HTTPException(status_code=401, detail="Invalid username or password")
        
    if not verify_password(login_req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password")
        
    if user.status == "suspended":
        raise HTTPException(status_code=403, detail="Account is suspended")
        
    ttl_hours = 24 * 30 if login_req.remember else 8
    token_data = {
        "sub": user.email,
        "username": user.username,
        "role": user.role,
        "uid": user.id,
        "tenant_id": user.tenant_id
    }
    
    token = create_jwt_token(token_data, expires_delta=timedelta(hours=ttl_hours))
    
    # Set cookie for web client
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        max_age=ttl_hours * 3600,
        samesite="lax",
        secure=False # Set to True in HTTPS production
    )
    
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in=ttl_hours * 3600,
        user=user.to_dict()
    )

@router.get("/api/verify")
@router.get("/api/sentinel/auth/me")
async def get_me(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    user = db.query(User).filter_by(email=current_user.get("sub")).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user.to_dict()

@router.post("/api/logout")
@router.post("/api/sentinel/auth/logout")
async def logout(response: Response):
    response.delete_cookie(key="access_token")
    return {"message": "Logged out successfully"}
