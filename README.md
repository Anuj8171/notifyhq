# NotifyHQ

A production-grade multi-tenant notification infrastructure API.
Companies plug into this service to send and manage notifications for their users — similar to how Novu or Knock work.

---

## What it does

- Companies sign up and get an API key
- They send notification events to NotifyHQ from their backend
- NotifyHQ queues the job, processes it, and delivers it
- Their users receive notifications in real time via WebSocket

---

## Tech Stack

| Technology | Purpose |
|---|---|
| Node.js + Express | API server |
| PostgreSQL | Primary database |
| Redis | Caching + queue backend |
| BullMQ | Job queue with retries |
| WebSockets (ws) | Real-time delivery |
| Nginx | Reverse proxy, load balancing, rate limiting |
| Docker + Compose | Containerization |
| Jest + Supertest | Integration testing |

---

## Architecture
```
Client → Nginx (port 80)
           ├── /api/*   → Load balanced Node instances
           ├── /ws      → WebSocket server
           └── /queues  → Bull Board dashboard

Node App → PostgreSQL  (persistent data)
         → Redis       (cache + queue)
         → BullMQ      (background job processing)
         → WebSocket   (real-time push to users)
```

---

## Project Structure
```
src/
├── config/
│   ├── db.js              PostgreSQL connection pool
│   ├── redis.js           Redis client and cache helpers
│   ├── logger.js          Winston logger
│   └── schema.sql         Database schema
├── models/
│   ├── tenant.model.js        Tenant queries with Redis caching
│   ├── apikey.model.js        API key generation and validation
│   ├── tenantUser.model.js    End user upsert
│   └── notification.model.js  Notification CRUD
├── middleware/
│   ├── auth.middleware.js     JWT and API key authentication
│   └── error.middleware.js    Centralized error handling
├── controllers/
│   ├── auth.controller.js         Register, login, me
│   ├── apikey.controller.js       Generate, list, revoke keys
│   └── notification.controller.js Send, list, mark read
├── routes/
│   └── index.js           All route definitions
├── queues/
│   └── notification.queue.js  BullMQ queue config
├── workers/
│   └── notification.worker.js Job processor
├── sockets/
│   └── socket.server.js   WebSocket server
└── app.js                 Entry point
tests/
├── integration/
│   ├── auth.test.js           Auth endpoint tests
│   └── notifications.test.js  Notification + isolation tests
nginx/
│   └── nginx.conf         Load balancing and rate limiting
Dockerfile                 Multi-stage production build
docker-compose.yml         All services
```

---

## Getting Started

### Prerequisites

- Node.js v20+
- Docker and Docker Compose

### Run with Docker (recommended)
```bash
# Clone the repo
git clone https://github.com/Anuj8171/notifyhq.git
cd notifyhq

# Copy env file
cp .env.example .env

# Start all services
docker-compose up --build
```

That starts:
- Node API on port 3000 (behind Nginx)
- PostgreSQL
- Redis
- Nginx on port 80

### Run locally without Docker
```bash
# Install dependencies
npm install

# Copy env file and fill in your local values
cp .env.example .env

# Create the database
psql -U postgres -c "CREATE DATABASE notifyhq;"
psql -U postgres -d notifyhq -f src/config/schema.sql

# Start the server
npm run dev
```

---

## API Reference

### Base URL
```
http://localhost/api/v1
```

### Authentication

Two types of authentication are used:

**JWT** — for tenant dashboard actions (register, login, manage keys)
```
Authorization: Bearer <token>
```

**API Key** — for sending notifications from your app server
```
X-API-Key: nhq_live_xxxxxxxxxxxxxxxx
```

---

### Auth Endpoints

#### Register a tenant
```
POST /auth/register
```
Body:
```json
{
  "name": "My Company",
  "email": "dev@mycompany.com",
  "password": "password123"
}
```
Response:
```json
{
  "tenant": { "id": "...", "name": "My Company", "plan": "free" },
  "token": "eyJhbG...",
  "apiKey": {
    "key": "nhq_live_a3f2c1d4...",
    "note": "Save this key — it will not be shown again"
  }
}
```

#### Login
```
POST /auth/login
```
Body:
```json
{
  "email": "dev@mycompany.com",
  "password": "password123"
}
```

#### Get current tenant
```
GET /auth/me
Authorization: Bearer <token>
```

---

### API Key Endpoints

All require `Authorization: Bearer <token>`

#### Generate a new key
```
POST /api-keys
Body: { "name": "Production Key" }
```

#### List all keys
```
GET /api-keys
```

#### Revoke a key
```
DELETE /api-keys/:id
```

---

### Notification Endpoints

All require `X-API-Key: nhq_live_...`

#### Send a notification
```
POST /notifications/send
```
Body:
```json
{
  "to": {
    "userId": "user_123",
    "email": "user@example.com"
  },
  "type": "inapp",
  "title": "Order Shipped",
  "message": "Your order #1234 is on its way"
}
```

Types available: `inapp` `email` `webhook`

Response:
```json
{
  "notificationId": "abc-123",
  "jobId": "45",
  "status": "queued"
}
```

#### Get notifications for a user
```
GET /notifications?userId=user_123&unreadOnly=true&limit=20&offset=0
```

#### Mark as read
```
PATCH /notifications/:id/read
```

---

### WebSocket

Connect your frontend to receive real-time notifications:
```
ws://localhost/ws?token=<JWT>&userId=<userId>
```

Incoming message format:
```json
{
  "type": "notification:new",
  "data": {
    "id": "abc-123",
    "title": "Order Shipped",
    "message": "Your order is on its way",
    "createdAt": "2024-01-15T10:23:01Z"
  }
}
```

Example client code:
```js
const ws = new WebSocket(
  `ws://localhost/ws?token=${tenantJWT}&userId=${currentUser.id}`
)

ws.onmessage = (event) => {
  const msg = JSON.parse(event.data)
  if (msg.type === 'notification:new') {
    showNotification(msg.data)
  }
}
```

---

## Scalability

#### Scale Node instances
```bash
docker-compose up --scale app=3
```
Nginx automatically load balances across all instances.

#### Rate limiting
Each tenant API key is rate limited to 100 requests per second at the Nginx level. One tenant cannot affect others.

#### Queue concurrency
The BullMQ worker processes 10 jobs simultaneously with automatic retries using exponential backoff.

---

## Queue Dashboard

Visit `http://localhost/queues` to see all jobs, retries, and failures in real time.

---

## Running Tests
```bash
# Make sure Postgres and Redis are running first

# Run all tests
npm test

# Run with verbose output
npm test -- --verbose
```

Tests cover:
- Tenant registration and login
- JWT authentication
- API key generation and validation
- Notification sending and listing
- Mark as read
- Multi-tenant data isolation

---

## Multi-Tenant Design

Every row in the database has a `tenant_id`. All queries are scoped to the authenticated tenant so companies can never access each other's data.

The isolation test verifies this:
```
Tenant A sends notification to user_99
Tenant B queries notifications for user_99
Tenant B gets empty array — sees nothing
```

---

## Environment Variables

See `.env.example` for all required variables.

| Variable | Description |
|---|---|
| `PORT` | Server port (default 3000) |
| `DB_HOST` | PostgreSQL host |
| `DB_NAME` | Database name |
| `DB_USER` | Database user |
| `DB_PASSWORD` | Database password |
| `REDIS_HOST` | Redis host |
| `JWT_SECRET` | Secret for signing JWT tokens |
| `API_KEY_PREFIX` | Prefix for generated API keys |

---

