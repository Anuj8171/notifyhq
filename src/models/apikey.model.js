import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { query } from "../config/db.js";
import { get, set } from "../config/redis.js";


const API_KEY_PREFIX = process.env.API_KEY_PREFIX || 'nhq_live_'
const CACHE_TTL = 600

export const ApiKeyModel = {
    async generate(tenantId, name='Default Key'){
        const rawKey = API_KEY_PREFIX+uuidv4().replace(/-/g,'');
        const keyHash = await bcrypt.hash(rawKey,10)
        const keyPrefix = rawKey.substring(0,16)

        const result = await query(
            `INSERT INTO api_keys(tenant_id, key_hash, key_prefix, name)
            VALUES ($1,$2,$3,$4)
            RETURNING id , key_prefix , name , created_at`,
        [tenantId,keyHash,keyPrefix,name])
        return {...result.rows[0],key:rawKey}

    },

async validate(rawKey) {
  if (!rawKey) return null;

  const prefix = rawKey.substring(0, 16);
  const cacheKey = `apikey:${prefix}`;

  const cached = await get(cacheKey);
  if (cached) return JSON.parse(cached);

  const result = await query(
    `SELECT ak.id, ak.key_hash, ak.tenant_id,
            t.name as t_name, t.plan
     FROM api_keys ak 
     JOIN tenants t ON t.id = ak.tenant_id
     WHERE ak.key_prefix = $1
       AND ak.is_active = true
       AND t.is_active = true`,
    [prefix]
  );

  if (!result.rows.length) return null;

  const row = result.rows[0];
  const isValid = await bcrypt.compare(rawKey, row.key_hash);
  if (!isValid) return null;

  const tenantData = {
    id: row.tenant_id,
    name: row.t_name,
    plan: row.plan,
    apiKeyId: row.id
  };

  await set(cacheKey, JSON.stringify(tenantData), CACHE_TTL);

  await query(
    `UPDATE api_keys SET last_used_at = NOW() WHERE id = $1`,
    [row.id]
  ).catch(console.error);

  return tenantData;
},

 async listByTenant(tenantId){
    const result = await db.query(
      `SELECT id, key_prefix, name, last_used_at, is_active, created_at
       FROM api_keys WHERE tenant_id = $1 ORDER BY created_at DESC`,
      [tenantId]
    )
    return result.rows
 },
 async revoke(keyId , tenantId){
    const result = await query(
        `UPDATE api_keys SET is_active = false
        where id = $1 AND tenant_id = $2
        RETURNING id , key_prefix`,
         [keyId, tenantId]
      
    )
    return result.rows[0] || null;
 }
}