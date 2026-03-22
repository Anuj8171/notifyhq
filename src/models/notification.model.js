import { query } from "../config/db.js"

export const NotificationModel = {
    async create({tenantId, userId , type , title , message , data={}}){
        const result = await query(
            `INSERT INTO notifications(tenant_id, user_id, type, title, message, data, status)
            VALUES ($1 ,$2 ,$3 ,$4 , $5, $6 , 'pending')
            RETURNING *`,
            [tenantId , userId , type , title , message , JSON.stringify(data)]
        )
        return result.rows[0]
    },
    async updateStatus(id, tenantId , status){
        const result = await query(
            `UPDATE notifications SET status = $1
            WHERE id= $2 AND tenant_id= $3
            RETURNING *`,
            [status, id, tenantId]
        )
         return result.rows[0] || null
    },
     async findByUser(tenantId, externalUserId, { limit = 20, offset = 0, unreadOnly = false } = {}){
        const unreadClause = unreadOnly ? `AND n.status != 'read'`:''
        const result = await query(
            `SELECT n.id, n.type , n.title, n.message,n.data,
            n.status,n.read_at, n.created_at
            FROM notifications n 
            JOIN tenant_users tu ON tu.id = n.user_id
            WHERE n.tenant_id = $1
            AND tu.external_id = $2
            ${unreadClause}
            ORDER BY n.created_at DESC
            LIMIT $3 OFFSET $4`,
            [tenantId, externalUserId, limit, offset]

        )
        return result.rows
     },
    
     async markRead(id, tenantId){
       const result = await query(
      `UPDATE notifications
       SET status = 'read', read_at = NOW()
       WHERE id = $1 AND tenant_id = $2 AND status != 'read'
       RETURNING *`,
      [id, tenantId]
    )
    return result.rows[0] || null
     },
    async getUnreadCount(tenantId, externalUserId){
        const result = await query(
            `SELECT COUNT(*) as count
            FROM notifications n
            JOIN tenant_users tu ON tu.id = n.user_id
            WHERE n.tenant_id = $1
             AND tu.external_id = $2
             AND n.status NOT IN ('read' , 'failed')`,
             [tenantId , externalUserId]
        )
        return parseInt(result.rows[0].count , 10)
    }
    
}