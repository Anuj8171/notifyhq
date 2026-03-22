import { logger } from "../config/logger.js"
import { WebSocketServer } from "ws"
const connections = new Map()




const initSocketServer = (server) => {
  const wss = new WebSocketServer({ server, path: '/ws' })

  wss.on('connection', (ws, req) => {

    // Parse query params from URL
    // ws://localhost:3000/ws?token=JWT&userId=user_99
    const url = new URL(req.url, 'http://localhost')
    const token = url.searchParams.get('token')
    const userId = url.searchParams.get('userId')

    // Validate inputs
    if (!token || !userId) {
      ws.close(1008, 'Missing token or userId')
      return
    }

    // Verify JWT token
    let tenant
    try {
      tenant = jwt.verify(token, process.env.JWT_SECRET)
    } catch (err) {
      ws.close(1008, 'Invalid token')
      return
    }

    // Create room key
    const roomKey = `${tenant.id}:${userId}`

    // Register this connection
    if (!connections.has(roomKey)) {
      connections.set(roomKey, new Set())
    }
    connections.get(roomKey).add(ws)

    logger.info('WebSocket connected', {
      tenantId: tenant.id,
      userId,
      totalConnections: connections.get(roomKey).size
    })

    // Tell the client they are connected
    ws.send(JSON.stringify({
      type: 'connected',
      message: 'Connected to NotifyHQ'
    }))

    // Keep connection alive with ping/pong
    ws.isAlive = true
    ws.on('pong', () => {
      ws.isAlive = true
    })

    // Clean up when user disconnects
    ws.on('close', () => {
      const room = connections.get(roomKey)
      if (room) {
        room.delete(ws)
        if (room.size === 0) {
          connections.delete(roomKey)
        }
      }
      logger.info('WebSocket disconnected', { tenantId: tenant.id, userId })
    })

    ws.on('error', (err) => {
      logger.error('WebSocket error', { error: err.message })
    })

  })

  // Heartbeat — ping every client every 30 seconds
  // If no pong back → connection is dead → terminate it
  const heartbeat = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (!ws.isAlive) {
        return ws.terminate()
      }
      ws.isAlive = false
      ws.ping()
    })
  }, 30000)

  wss.on('close', () => {
    clearInterval(heartbeat)
  })

  logger.info('WebSocket server ready at /ws')
  return wss
}

const emitToUser = (tenantId, userId, event, data) => {
  const roomKey = `${tenantId}:${userId}`
  const room = connections.get(roomKey)

  if (!room || room.size === 0) {
    logger.debug('No active connections for user', { tenantId, userId })
    return
  }

  const payload = JSON.stringify({
    type: event,
    data,
    timestamp: new Date()
  })

  room.forEach((ws) => {
    if (ws.readyState === 1) {
      ws.send(payload)
    }
  })

  logger.info('Event emitted to user', {
    event,
    tenantId,
    userId,
    connections: room.size
  })
}

const getConnectionCount = () => {
  let total = 0
  connections.forEach(room => { total += room.size })
  return total
}



export { initSocketServer , emitToUser , getConnectionCount };