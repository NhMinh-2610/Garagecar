FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_DISABLE_PIP_VERSION_CHECK=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends nginx \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY be/requirements.txt .
RUN pip install --no-cache-dir --upgrade pip setuptools wheel \
    && pip install --no-cache-dir -r requirements.txt
COPY be/ .
COPY fe/ /fe/
COPY deploy/railway/start.py deploy/railway/nginx.conf.template /deployment/

RUN useradd --uid 10001 --create-home appuser
USER appuser

EXPOSE 8080
CMD ["python", "/deployment/start.py"]
