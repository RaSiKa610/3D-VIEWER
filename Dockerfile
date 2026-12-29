FROM node:22-bookworm-slim AS frontend
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=5000 \
    PYTHON=/opt/venv/bin/python PYTHONDONTWRITEBYTECODE=1 \
    OPENBLAS_NUM_THREADS=1
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates python3-venv libstdc++6 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*
COPY backend/requirements.txt ./backend/
RUN python3 -m venv /opt/venv \
    && "$PYTHON" -m pip install --no-cache-dir --only-binary=:all: -r backend/requirements.txt
COPY backend/package.json backend/package-lock.json ./backend/
RUN npm ci --prefix backend --omit=dev --no-audit --no-fund
COPY backend/server.js backend/runtime.js ./backend/
COPY backend/processing/floorplan_to_json.py ./backend/processing/
COPY --from=frontend /app/dist ./dist
USER node
RUN node -e "require('./backend/runtime').findPython()"
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "backend/server.js", "--web"]
