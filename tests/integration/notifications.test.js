import request from 'supertest'
import { client, connect } from '../../src/config/redis'

import { app } from '../../src/app'
import { pool, query } from '../../src/config/db'




let tenantToken 
let apiKey
let tenant2ApiKey
  

beforeAll(async ()=>{
    await connect()
    await query(`DELETE FROM tenants WHERE email IN ('notifytest@test.com', 'tenant2@test.com')`)
    const res = await request(app)
    .post('/api/v1/auth/register')
    .send({name: 'Notify Test Co', email: 'notifytest@test.com', password: 'password123' })

    tenantToken = res.body.token
    apiKey = res.body.apiKey.key
})


afterAll(async ()=>{
    await query(`DELETE FROM tenants WHERE email IN ('notifytest@test.com', 'tenant2@test.com')`)
    await pool.end();
    await client.quit();
})

describe('POST /api/v1/notifications/send' , ()=>{
    it('should queue a notification and return 202', async ()=>{
        const res = await request(app)
        .post('/api/v1/notifications/send')
        .set('X-API-Key', apiKey)
        .send({
            to: {userId: 'user_001', email: 'user@example.com'},
            type: 'inapp',
            title: 'Hello',
            message: 'Test notification'
        })

    expect(res.status).toBe(202)
    expect(res.body.status).toBe('queued')
    expect(res.body.notificationId).toBeDefined()
    expect(res.body.jobId).toBeDefined()
    })

    it('should default type to inapp when not provided', async () => {
    const res = await request(app)
      .post('/api/v1/notifications/send')
      .set('X-API-Key', apiKey)
      .send({ to: { userId: 'user_001' }, message: 'No type provided' })

    expect(res.status).toBe(202)
  })
  it('should reject missing message', async()=>{
     const res = await request(app)
      .post('/api/v1/notifications/send')
      .set('X-API-Key', apiKey)
      .send({ to: { userId: 'user_001' } })

    expect(res.status).toBe(400)
  })
  it('should reject invalid type', async () => {
    const res = await request(app)
      .post('/api/v1/notifications/send')
      .set('X-API-Key', apiKey)
      .send({ to: { userId: 'user_001' }, message: 'Test', type: 'sms' })

    expect(res.status).toBe(400)
  })

   it('should reject missing API key', async () => {
    const res = await request(app)
      .post('/api/v1/notifications/send')
      .send({ to: { userId: 'user_001' }, message: 'Test' })

    expect(res.status).toBe(401)
    expect(res.body.error).toBe('Missing X-API-Key header')
  })

})


describe('GET /api/v1/notifications' , ()=>{
    beforeAll(async () => {
    await request(app)
      .post('/api/v1/notifications/send')
      .set('X-API-Key', apiKey)
      .send({ to: { userId: 'list_user' }, message: 'For listing' })
  })
    
  it('should return notifications for a user', async () => {
    const res = await request(app)
      .get('/api/v1/notifications?userId=list_user')
      .set('X-API-Key', apiKey)

    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.notifications)).toBe(true)
    expect(res.body.notifications.length).toBeGreaterThan(0)
    expect(res.body.unreadCount).toBeGreaterThanOrEqual(0)
  })
  it('should require userId param', async () => {
    const res = await request(app)
      .get('/api/v1/notifications')
      .set('X-API-Key', apiKey)

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('userId query parameter is required')
  })
    it('should respect limit and offset', async () => {
    const res = await request(app)
      .get('/api/v1/notifications?userId=list_user&limit=1&offset=0')
      .set('X-API-Key', apiKey)

    expect(res.status).toBe(200)
    expect(res.body.notifications.length).toBeLessThanOrEqual(1)
  })
})


describe('PATCH /api/v1/notifications/:id/read',()=>{
 let notificationId

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/v1/notifications/send')
      .set('X-API-Key', apiKey)
      .send({ to: { userId: 'read_user' }, message: 'Mark me as read' })

    notificationId = res.body.notificationId
  })

  it('should return 404 for non-existent notification',async()=>{
    const res =await request(app)
    .patch(`/api/v1/notifications/${notificationId}/read`)
    .set('X-API-Key', apiKey)
 
    expect(res.status).toBe(200)
    expect(res.body.notification.status).toBe('read')
    expect(res.body.notification.read_at).toBeDefined()
  })

   it('should return 404 for non-existent notification', async () => {
    const res = await request(app)
      .patch('/api/v1/notifications/00000000-0000-0000-0000-000000000000/read')
      .set('X-API-Key', apiKey)

    expect(res.status).toBe(404)
  })
})


describe('Multi-tenant isolation',()=>{
beforeAll(async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Tenant 2', email: 'tenant2@test.com', password: 'password123' })

    tenant2ApiKey = res.body.apiKey.key
  })

it('tenant 2 cannot see tenant 1 notifications', async ()=>{
    await request(app)
    .post('/api/v1/notifications/send')
    .set('X-API-Key', apiKey)
    .send({ to: { userId: 'shared_user' }, message: 'Tenant 1 private' })

    const res = await request(app)
     .get('/api/v1/notifications?userId=shared_user')
     .set('X-API-Key', tenant2ApiKey)


     expect(res.status).toBe(200)
     expect(res.body.notifications).toHaveLength(0)
})
it('tenant 2 cannot mark tenant 1 notification as read',async ()=>{
    const sendRes = await request(app)
      .post('/api/v1/notifications/send')
      .set('X-API-Key', apiKey)
      .send({ to: { userId: 'isolation_user' }, message: 'Tenant 1 only' })

       const res = await request(app)
      .patch(`/api/v1/notifications/${sendRes.body.notificationId}/read`)
      .set('X-API-Key', tenant2ApiKey)

    expect(res.status).toBe(404)
})
})