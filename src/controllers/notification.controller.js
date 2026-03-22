import Joi from "joi"
import { logger } from "../config/logger.js"
import { TenantUserModel } from "../models/tenantUser.model.js"
import { NotificationModel } from "../models/notification.model.js"
import { notificationQueue } from "../queues/notification.queue.js"

const sendSchema = Joi.object({
  to: Joi.object({
    userId: Joi.string().required(),
    email: Joi.string().email().optional(),
  }).required(),
  type: Joi.string().valid('inapp', 'email', 'webhook').default('inapp'),
  title: Joi.string().max(255).optional(),
  message: Joi.string().required(),
  data: Joi.object().default({}),
})

export const NotificationController = {

  async send(req, res, next) {
    try {
      const { error, value } = sendSchema.validate(req.body)
      if (error) return res.status(400).json({ error: error.details[0].message })

      const { to, type, title, message, data } = value
      const tenantId = req.tenant.id

      const user = await TenantUserModel.findOrCreate(tenantId, to.userId, {
        email: to.email
      })

      const notification = await NotificationModel.create({
        tenantId,
        userId: user.id,
        type,
        title,
        message,
        data
      })

      const job = await notificationQueue.add('send-notification', {
        notificationId: notification.id,
        tenantId,
        userId: user.id,
        externalUserId: to.userId,
        type,
        title,
        message,
        data,
        email: to.email
      })

      await NotificationModel.updateStatus(notification.id, tenantId, 'queued')

      logger.info('Notification queued', {
        tenantId,
        notificationId: notification.id,
        jobId: job.id
      })

      res.status(202).json({
        message: 'Notification queued for delivery',
        notificationId: notification.id,
        jobId: job.id,
        status: 'queued'
      })
    } catch (err) {
      next(err)
    }
  },

  async list(req, res, next) {
    try {
      const { userId, unreadOnly, limit = 20, offset = 0 } = req.query

      if (!userId) {
        return res.status(400).json({ error: 'userId query parameter is required' })
      }

      const notifications = await NotificationModel.findByUser(
        req.tenant.id,
        userId,
        {
          limit: parseInt(limit),
          offset: parseInt(offset),
          unreadOnly: unreadOnly === 'true'
        }
      )

      const unreadCount = await NotificationModel.getUnreadCount(req.tenant.id, userId)

      res.json({
        notifications,
        unreadCount,
        limit: parseInt(limit),
        offset: parseInt(offset)
      })
    } catch (err) {
      next(err)
    }
  },

  async markRead(req, res, next) {
    try {
      const notification = await NotificationModel.markRead(
        req.params.id,
        req.tenant.id
      )

      if (!notification) {
        return res.status(404).json({ error: 'Notification not found' })
      }

      res.json({ message: 'Notification marked as read', notification })
    } catch (err) {
      next(err)
    }
  }

}
