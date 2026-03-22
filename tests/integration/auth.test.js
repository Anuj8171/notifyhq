import request from 'supertest'
import { app } from "../../src/app"

import { client, connect } from "../../src/config/redis"
import { pool, query } from '../../src/config/db'

beforeAll(async ()=>{
    await connect()
})

beforeEach(async () => {
  await query(`DELETE FROM tenants WHERE email LIKE '%@test.com'`)
})

afterAll(async () => {
  await query(`DELETE FROM tenants WHERE email LIKE '%@test.com'`)
  await pool.end()
  await client.quit()
})

describe('post /api/v1/auth/register',()=>{
  it('should register a new tenant and return token and API key', async ()=>{
    const res = await request(app)
    .post('/api/v1/auth/register')
    .send({
        name: 'Test Company',
        email: 'register@test.com',
        password: 'password123'
    })

    expect(res.status).toBe(201)
    expect(res.body.token).toBeDefined()
    expect(res.body.tenant.email).toBe('register@test.com')
    expect(res.body.tenant.plan).toBe('free')
    expect(res.body.apiKey.key).toMatch(/^nhq_live_/)
    expect(res.body.tenant.password_hash).toBeUndefined()
  }) 

  it('should reject duplicate email with 409' , async() =>{
    await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'First', email: 'dupe@test.com', password: 'password123' })

     const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Second', email: 'dupe@test.com', password: 'password123' })
        
      expect(res.status).toBe(409)
      expect(res.body.error).toBe('Email already registered')
  })

   it('should reject password shorter than 8 characters', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Test', email: 'short@test.com', password: '123' })

    expect(res.status).toBe(400)
  })

  it('should reject invalid email format' , async()=>{
    const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Test', email: 'notanemail', password: 'password123' })
    
    expect(res.status).toBe(400)
  })


  it('should reject missing required fields', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'missing@test.com' })

    expect(res.status).toBe(400)
  })
})


describe('POST /api/v1/auth/login', ()=>{
  beforeEach(async() =>{
    await request(app)
    .post('/api/v1/auth/register')
    .send({name: 'Login Test', email: 'login@test.com', password: 'password123' })
  })

  it('should return token on valid credentials' , async ()=>{
      const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'login@test.com', password: 'password123' })

      expect(res.status).toBe(200)
      expect(res.body.token).toBeDefined()
      expect(res.body.tenant.email).toBe('login@test.com')
      expect(res.body.tenant.password_hash).toBeUndefined()

  })
 
  it('should reject wrong password with 401', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'login@test.com', password: 'wrongpassword' })

    expect(res.status).toBe(401)
    expect(res.body.error).toBe('Invalid credentials')
  })

 it('should reject non-existent email with 401', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'ghost@test.com', password: 'password123' })

    expect(res.status).toBe(401)
  })

})


describe('GET /api/v1/auth/me',()=>{
  it('should return tenant data with valid JWT' , async()=>{
    const register = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Me Test', email: 'me@test.com', password: 'password123' })

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${register.body.token}`)

    expect(res.status).toBe(200)
    expect(res.body.tenant.email).toBe('me@test.com')
  })

  it('should reject request with no token', async ()=>{
    const res = await request(app).get('/api/v1/auth/me')
   expect(res.status).toBe(401)
  })
   
  it('should reject request with invalid token' , async()=>{
     const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer thisisnotavalidtoken')

      expect(res.status).toBe(401)
  })
})