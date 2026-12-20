from __future__ import annotations

from contextlib import asynccontextmanager
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from infra.data_manager import DataManager
from infra.service.industry_performance import (
    IndustryPerformanceService,
)
from infra.service.stock_financial_service import StockFinancialService
from infra.service.auth_store import init_auth_store

from infra.service import app_state

from infra.service.routers.system import router as system_router
from infra.service.routers.industry import router as industry_router
from infra.service.routers.stock import router as stock_router
from infra.service.routers.crypto import router as crypto_router
from infra.service.routers.auth import router as auth_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("=" * 60)
    print("正在启动 STOCK LAB 服务...")
    print("=" * 60)

    try:
        load_dotenv()
        init_auth_store()

        # ====================================================
        # 股票数据服务
        # ====================================================

        provider_name = os.getenv("STOCK_DATA_PROVIDER", "yinhe").strip().lower()
        provider_config = {
            "username": os.getenv("amazing_username", ""),
            "password": os.getenv("amazing_password", ""),
            "host": os.getenv("amazing_host", ""),
            "port": int(os.getenv("amazing_port", "0")),
            "local_path": os.getenv("local_path", os.path.curdir),
        }

        # 未提供完整连接参数时，保留 Provider 自己的 dotenv 加载逻辑。
        if not all(
            provider_config.get(key)
            for key in ("username", "password", "host", "port")
        ):
            provider_config = {}

        app_state.data_manager = DataManager(
            provider_name=provider_name,
            config=provider_config,
        )

        if not app_state.data_manager.start():
            raise RuntimeError(
                f"股票数据源启动失败：{provider_name}"
            )

        app_state.financial_service = StockFinancialService(app_state.data_manager)

        print(f"✅ 股票数据服务启动成功：{provider_name}")

        # ====================================================
        # 行业行情服务
        # ====================================================

        industry_mode = os.getenv("INDUSTRY_PERFORMANCE_MODE", "real").strip().lower()
        app_state.industry_performance_service = IndustryPerformanceService(
            app_state.data_manager,
            mode=industry_mode,
        )

        print("✅ 行业行情服务启动成功")

        yield

    finally:
        print("=" * 60)
        print("正在关闭 STOCK LAB 服务...")
        print("=" * 60)

        # ====================================================
        # 行业行情服务
        # ====================================================

        app_state.industry_performance_service = None

        # ====================================================
        # 数据服务
        # ====================================================

        if app_state.data_manager is not None:
            try:
                app_state.data_manager.stop()
            except Exception as exc:
                print(f"⚠️ 数据服务关闭失败：{exc}")
            finally:
                app_state.data_manager = None

        app_state.financial_service = None


app = FastAPI(
    title="STOCK LAB API",
    description="股票与市场数据研究 API",
    version="1.0.0",
    lifespan=lifespan,
)


# ============================================================
# API Routers
# ============================================================

app.include_router(system_router)
app.include_router(stock_router)
app.include_router(crypto_router)
app.include_router(auth_router)
app.include_router(industry_router)


# ============================================================
# Static Files
# ============================================================

FRONTEND_DIR = Path("docs")


app.mount(
    "/css",
    StaticFiles(directory=FRONTEND_DIR / "css"),
    name="css",
)

app.mount(
    "/js",
    StaticFiles(directory=FRONTEND_DIR / "js"),
    name="js",
)

app.mount(
    "/market",
    StaticFiles(
        directory=FRONTEND_DIR / "market",
        html=True,
    ),
    name="market",
)

app.mount(
    "/stock",
    StaticFiles(
        directory=FRONTEND_DIR / "stock",
        html=True,
    ),
    name="stock",
)

app.mount(
    "/trade",
    StaticFiles(
        directory=FRONTEND_DIR / "trade",
        html=True,
    ),
    name="trade",
)

app.mount(
    "/tools",
    StaticFiles(
        directory=FRONTEND_DIR / "tools",
        html=True,
    ),
    name="tools",
)

app.mount(
    "/news",
    StaticFiles(
        directory=FRONTEND_DIR / "news",
        html=True,
    ),
    name="news",
)

app.mount(
    "/research",
    StaticFiles(
        directory=FRONTEND_DIR / "research",
        html=True,
    ),
    name="research",
)

app.mount(
    "/components",
    StaticFiles(
        directory=FRONTEND_DIR / "components",
        html=True,
    ),
    name="components",
)

app.mount(
    "/data",
    StaticFiles(
        directory="data",
        html=True,
    ),
    name="data",
)


# ============================================================
# Root
# ============================================================


@app.get("/")
def index():
    return FileResponse(FRONTEND_DIR / "index.html")
