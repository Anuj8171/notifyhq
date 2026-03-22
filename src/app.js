import 'dotenv/config'
import express from 'express'
import http from 'http'
import morgan from 'morgan'
import { logger } from './config/logger.js'
import { ExpressAdapter } from '@bull-board/express'
import { createBullBoard } from '@bull-board/api'
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter'
import { notificationQueue } from './queues/notification.queue.js'
import { errorHandler, notFound } from './middleware/error.middleware.js'
import { connect } from './config/redis.js'
import { initSocketServer } from './sockets/socket.server.js'
import { router } from './routes/index.js'

const app =  express()
// dotenv.config()
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

app.use(
    morgan('combined', {
        stream : { write: (msg)=> logger.info(msg.trim())}
    })
)


const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/queues')

createBullBoard({
    queues: [new BullMQAdapter(notificationQueue)],
    serverAdapter
})

app.use('/queues', serverAdapter.getRouter())

app.use('/api/v1', router)

app.use(notFound)
app.use(errorHandler)


const server = http.createServer(app)

const start = async ()=>{
    try{
        await connect()
        logger.info('Redis connected')

        initSocketServer(server)
        await import('./workers/notification.worker.js')
        logger.info('Notification worker started')
        const PORT = process.env.PORT || 3000
        server.listen(PORT, () => {
        logger.info(`Server running on port ${PORT}`)
        logger.info(`API: http://localhost:${PORT}/api/v1`)
        logger.info(`Queue dashboard: http://localhost:${PORT}/queues`)
        logger.info(`WebSocket: ws://localhost:${PORT}/ws`)

    })
    }catch (err) {
         logger.error('Failed to start server', { error: err.message })
         process.exit(1)
    }
}
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully')
  server.close(() => {
    logger.info('HTTP server closed')
    process.exit(0)
  })
})

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully')
  server.close(() => {
    logger.info('HTTP server closed')
    process.exit(0)
  })
})

if (process.argv[1] === new URL(import.meta.url).pathname) {
  start()
}


export {server , app}
