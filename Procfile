release: alembic upgrade head
web: gunicorn app.main:app -k uvicorn_worker.UvicornWorker -w ${WEB_CONCURRENCY:-1} -b 0.0.0.0:$PORT --forwarded-allow-ips '*'
