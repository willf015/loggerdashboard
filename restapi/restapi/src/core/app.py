def create_app():
    from fastapi import FastAPI
    from src.api.routes import tide, logging, router

    app = FastAPI(title="Tide REST API", version="1.0.0")

    # Include the API router
    app.include_router(tide.router, prefix="/api/v1")
    app.include_router(logging.router, prefix="/api/v1")
    app.include_router(router.router, prefix="/api/v1")

    return app


def create_production_app():
    from fastapi import FastAPI
    from src.api.routes import tide, logging, router

    app = FastAPI(title="Tide REST API", version="1.0.0")

    # Include the API router
    app.include_router(tide.router, prefix="/api/v1")
    app.include_router(logging.router, prefix="/api/v1")
    app.include_router(router.router, prefix="/api/v1")

    # Additional production-specific configurations can be added here

    return app
