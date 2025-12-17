# LondonCafe POS (MVP)


## Requisitos
- Node 20+
- Docker (opcional) y Docker Compose


## Desarrollo local (sin Docker)
1. MongoDB local o Docker `docker run -p 27017:27017 mongo:6`
2. API
```bash
cd apps/api
npm i
npm run dev
# en otra terminal: npm run seed