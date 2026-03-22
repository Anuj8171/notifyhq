import { Worker } from "bullmq";
import { NotificationModel } from "../models/notification.model.js";
import { logger } from "../config/logger.js";

const connection = {
    host : process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379
}


const processNotification = async (job) =>{
    const {
    notificationId,
    tenantId,
    type,
    title,
    message,
    email,
    externalUserId
    } = job.data
   
    logger.info('Processing job' , {jobId: job.id , notificationId , type})

    await NotificationModel.updateStatus(notificationId, tenantId, 'processing')

    switch (type) {
    case 'inapp':
      await handleInApp(job.data)
      break
    case 'email':
      await handleEmail(job.data)
      break
    case 'webhook':
      await handleWebhook(job.data)
      break
    default:
      throw new Error(`Unknown notification type: ${type}`)
  }
  await NotificationModel.updateStatus(notificationId, tenantId, 'sent')
  logger.info('Job completed', { jobId: job.id, notificationId })
    return { success: true, notificationId }

}

const handleInApp = async (data) => {
  const { tenantId, externalUserId, notificationId, title, message } = data

  const  { emitToUser } = await import("../sockets/socket.server")

  emitToUser(tenantId, externalUserId, 'notification:new', {
    id: notificationId,
    title,
    message,
    createdAt: new Date()
  })
}

const handleEmail = async (data) => {
  const { email, title, message } = data

  if (!email) {
    throw new Error('Email address required for email notifications')
  }

  // TODO: plug in Nodemailer or Resend here later
  logger.info('Email notification (simulated)', { to: email, title })

  await new Promise(resolve => setTimeout(resolve, 100))
}

const handleWebhook = async (data) => {
  const { tenantId, notificationId } = data

  // TODO: fetch tenant webhook URL from DB and POST to it
  logger.info('Webhook notification (simulated)', { tenantId, notificationId })

  await new Promise(resolve => setTimeout(resolve, 100))
}

const notificationWorker = new Worker('notifications', processNotification, {
  connection,
  concurrency: 10
})

notificationWorker.on('completed', (job, result) => {
  logger.info('Worker completed job', { jobId: job.id })
})

notificationWorker.on('failed', (job, err) => {
  logger.error('Worker failed job', {
    jobId: job.id,
    error: err.message,
    attempts: job.attemptsMade
  })

  // If all retries exhausted — mark as failed in DB
  if (job.attemptsMade >= job.opts.attempts) {
    NotificationModel.updateStatus(
      job.data.notificationId,
      job.data.tenantId,
      'failed'
    ).catch(console.error)
  }
})

notificationWorker.on('error', (err) => {
  logger.error('Worker error', { error: err.message })
})

export { notificationWorker }