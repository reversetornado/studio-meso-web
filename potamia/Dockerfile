FROM python:3.12-slim
WORKDIR /app
COPY pyproject.toml ./
COPY potamia ./potamia
RUN pip install --no-cache-dir ".[ai]"
COPY web ./web
COPY radar_sources.yaml ./
# Run the code in /app, which sits next to web/, not the copy pip installed elsewhere.
ENV PYTHONPATH=/app PYTHONUNBUFFERED=1 POTAMIA_FILES_DIR=/data/files
RUN chmod -R a+rX /app && useradd -m app && mkdir -p /data/files && chown -R app:app /data
USER app
VOLUME /data
EXPOSE 8000
CMD ["potamia", "serve", "--port", "8000"]
