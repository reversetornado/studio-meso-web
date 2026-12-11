FROM python:3.12-slim
WORKDIR /app
COPY pyproject.toml ./
COPY potamia ./potamia
RUN pip install --no-cache-dir ".[ai]"
COPY web ./web
COPY radar_sources.yaml ./
ENV POTAMIA_FILES_DIR=/data/files
VOLUME /data
EXPOSE 8000
CMD ["potamia", "serve", "--port", "8000"]
