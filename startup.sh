#!/usr/bin/env bash
set -euo pipefail

# Azure App Service startup command for the Flask app.
# Runs from repository root and serves the app from demo/wsgi.py.
exec gunicorn --chdir demo --bind=0.0.0.0:${PORT:-8000} --timeout 180 --workers ${WEB_CONCURRENCY:-2} wsgi:app
