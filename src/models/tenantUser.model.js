import { query } from "../config/db.js"

export const TenantUserModel = {
    async findOrCreate(tenantId , externalId, {email,metadata ={}}={}){
        const result = await query(
            `INSERT INTO tenant_users(tenant_id , external_id , email , metadata)
            VALUES ($1,$2,$3,$4)
            ON CONFLICT (tenant_id, external_id)
            DO UPDATE SET
            email = COALESCE(EXCLUDED.email , tenant_users.email),
            metadata = tenant_users.metadata || EXCLUDED.metadata
            RETURNING *`,
        [tenantId , externalId , email , JSON.stringify(metadata)])
        
    return result.rows[0]
},
async findByExternalId(tenantId , externalId){
    const result = await query(
        `SELECT * FROM tenant_users
        where tenant_id = $1 AND external_id = $2`,
        [tenantId , externalId]
    )
    return result.rows[0] || null
}

}