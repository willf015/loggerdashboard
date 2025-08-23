import uvicorn
import sys
import os

if __name__ == "__main__":
    PROJECT_PATH = os.getcwd()
    SOURCE_PATH = os.path.abspath(PROJECT_PATH)
    sys.path.append(SOURCE_PATH)


from src.core.app import create_app, create_production_app


# Fix paths for development environment


def main() -> None:
    """
    Main application entry point for command-line execution.

    Automatically selects between development and production configurations
    based on the ENVIRONMENT setting.
    """
    # Choose app configuration based on environment
    if True:
        app = create_production_app()
        # Production server configuration
        uvicorn.run(
            app, host="0.0.0.0", port=8000, log_level="info", access_log=True, workers=1
        )
    else:
        # Development server configuration with reload support
        uvicorn.run(
            "src.main:app",  # Use import string for reload support
            host="0.0.0.0",
            port=8000,
            log_level="info",
            reload=True,
            reload_dirs=["src"],
        )


# Create the FastAPI application instance
# This is used by ASGI servers like uvicorn, gunicorn, etc.
app = create_app()

# Export for programmatic access
__all__ = ["app", "main"]

if __name__ == "__main__":
    main()
