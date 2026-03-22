import express from "express";
import { AuthController } from "../controllers/auth.controller.js";
import { authenticateJWT, authenticationApiKey } from "../middleware/auth.middleware.js";
import { ApiKeyController } from "../controllers/apikey.controller.js";
import { NotificationController } from "../controllers/notification.controller.js";



const router = express.Router();


router.post('/auth/register',AuthController.register)
router.post('/auth/login',AuthController.login)
router.get('/auth/me', authenticateJWT , AuthController.me)


router.post('/api-key', authenticateJWT , ApiKeyController.generate)
router.get('/api-key', authenticateJWT , ApiKeyController.list)
router.delete('/api-key/:id', authenticateJWT , ApiKeyController.revoke)

router.post('/notifications/send',  authenticationApiKey, NotificationController.send)
router.get('/notifications',  authenticationApiKey, NotificationController.list)
router.patch('/notifications/:id/read', authenticationApiKey, NotificationController.markRead)


router.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() })
})


export {router}