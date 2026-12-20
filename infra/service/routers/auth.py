from __future__ import annotations

import os
import re

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

from infra.service.auth_store import (
    SESSION_DAYS,
    add_watchlist_item,
    create_session,
    create_user,
    delete_session,
    get_session_user,
    list_watchlist,
    remove_watchlist_item,
    verify_user,
)
from utils.stock_industry_classification import get_stock_industry_category


router = APIRouter(prefix="/api", tags=["account"])
SESSION_COOKIE = "stock_lab_session"


class Credentials(BaseModel):
    username: str
    password: str


class WatchlistItem(BaseModel):
    symbol: str


def _current_user(request: Request) -> dict:
    user = get_session_user(request.cookies.get(SESSION_COOKIE))
    if user is None:
        raise HTTPException(status_code=401, detail="请先登录")
    return user


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE,
        value=token,
        max_age=SESSION_DAYS * 24 * 60 * 60,
        httponly=True,
        secure=os.getenv("SESSION_COOKIE_SECURE", "false").lower() == "true",
        samesite="lax",
        path="/",
    )


@router.post("/auth/register")
def register(payload: Credentials, response: Response):
    username = payload.username.strip()
    if not re.fullmatch(r"[A-Za-z0-9_.-]{3,32}", username):
        raise HTTPException(
            status_code=400,
            detail="用户名需为 3–32 位字母、数字、点、下划线或连字符",
        )
    if len(payload.password) < 8 or len(payload.password) > 128:
        raise HTTPException(status_code=400, detail="密码长度需为 8–128 位")
    try:
        user_id = create_user(username, payload.password)
    except Exception as exc:
        if "UNIQUE constraint failed" in str(exc):
            raise HTTPException(status_code=409, detail="用户名已存在") from exc
        raise
    token, _ = create_session(user_id)
    _set_session_cookie(response, token)
    return {"success": True, "user": {"id": user_id, "username": username}}


@router.post("/auth/login")
def login(payload: Credentials, response: Response):
    user = verify_user(payload.username.strip(), payload.password)
    if user is None:
        raise HTTPException(status_code=401, detail="用户名或密码错误")
    token, _ = create_session(user["id"])
    _set_session_cookie(response, token)
    return {"success": True, "user": user}


@router.post("/auth/logout")
def logout(request: Request, response: Response):
    delete_session(request.cookies.get(SESSION_COOKIE))
    response.delete_cookie(
        key=SESSION_COOKIE,
        path="/",
        httponly=True,
        secure=os.getenv("SESSION_COOKIE_SECURE", "false").lower() == "true",
        samesite="lax",
    )
    return {"success": True}


@router.get("/auth/me")
def me(request: Request):
    user = get_session_user(request.cookies.get(SESSION_COOKIE))
    return {"authenticated": user is not None, "user": user}


@router.get("/watchlist")
def get_watchlist(request: Request):
    user = _current_user(request)
    items = list_watchlist(user["id"])
    return {"success": True, "count": len(items), "data": items}


@router.post("/watchlist")
def add_watchlist(payload: WatchlistItem, request: Request):
    user = _current_user(request)
    symbol = payload.symbol.strip().split(".", 1)[0]
    if not re.fullmatch(r"\d{6}", symbol):
        raise HTTPException(status_code=400, detail="股票代码格式无效")
    industry = get_stock_industry_category(symbol)
    name = industry.name if industry is not None else None
    add_watchlist_item(user["id"], symbol, name)
    return {"success": True, "symbol": symbol, "name": name}


@router.delete("/watchlist/{symbol}")
def delete_watchlist(symbol: str, request: Request):
    user = _current_user(request)
    code = symbol.strip().split(".", 1)[0]
    if not re.fullmatch(r"\d{6}", code):
        raise HTTPException(status_code=400, detail="股票代码格式无效")
    remove_watchlist_item(user["id"], code)
    return {"success": True, "symbol": code}
