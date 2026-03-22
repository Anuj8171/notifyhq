import bcrypt from "bcryptjs";
import { query } from "../config/db.js";
import { del, get } from "../config/redis.js";

const CACHE_TTL = 300

export const TenantModel ={
    async create ({name,email,password}){
        const passwordHash =  await bcrypt.hash(password,12);
        const result =await query(
            `INSERT INTO TenantS (name , email ,password_hash)
            VALUES ($1,$2,$3)
            RETURNING id , name , email , plan , is_active , created_at`,
            [name , email , passwordHash]

        )
        return result.rows[0]
    },

    async findByEmail(email){
        const result =  await query(
            `SELECT * FROM tenants WHERE email = $1 AND is_active = true`,
        [email])
    return result.rows[0];
    },

    async findById(id){
        const cacheKey = `tenant:${id}`
        const cached = await get(cacheKey);
        if(cached) return cached
       const result = await db.query(
      `SELECT id, name, email, plan, is_active, created_at
       FROM tenants WHERE id = $1 AND is_active = true`,
      [id]
    )
     const tenant = result.rows[0] || null;
     if(tenant) await set(cacheKey,tenant, CACHE_TTL)
     return tenant
    },
    
    async verifyPassword(painPassword,hash){
        return bcrypt.compare(painPassword,hash)
    },
    async invalidateCache(id){
        await del(`tenant:${id}`)
    }

    }