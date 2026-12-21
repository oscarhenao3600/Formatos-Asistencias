FROM node:20-bookworm-slim

# Instalar LibreOffice Writer headless + fuentes estándar para conversión 100% fiel de DOCX oficial a PDF firmado
RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice-writer \
    libreoffice-core \
    fonts-liberation \
    fonts-dejavu-core \
    fontconfig \
    ca-certificates \
    && fc-cache -fv \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

RUN mkdir -p /app/storage/generated /app/storage/signatures

ENV NODE_ENV=production
ENV PORT=4001
ENV STORAGE_DIR=/app/storage
ENV LIBREOFFICE_BIN=/usr/bin/libreoffice

EXPOSE 4001

CMD ["node", "src/index.js"]
