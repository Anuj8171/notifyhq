import { logger } from "../config/logger.js"
import { ApiKeyModel } from "../models/apikey.model.js"


export const ApiKeyController ={
    async generate(req , res , next){
        try{
            const {name } = req.body
            const tenantId = req.tenant.id
            const apiKey = await ApiKeyModel.generate(tenantId , name || 'New Key')
            logger.info('API kwy generated',{tenantId , KeyId: apiKey.id})

            res.status(201).json({
                message: 'API key created',
               apiKey: {
                id: apiKey.id,
                key: apiKey.key,
                prefix: apiKey.key_prefix,
                name: apiKey.name,
                createdAt: apiKey.created_at,
                note: 'Save this key — it will not be shown again'
                }
            })
        }catch(err){
            next(err)
        }
    },
    async list(req , res , next){
        try{
            const keys = await ApiKeyModel.listByTenant(req.tenant.id)
            res.json({apiKeys : keys})
    } catch (err) {next(err)}
    },

    async revoke(req , res , next) {
        try{
            const key =  await ApiKeyModel.revoke(req.params.id , req.tenant.id)
            if(!key) return res.status(404).json({error:'API key not found'})
            logger.info('API Key revoked', {tenantId: req.tenant.id, keyId: req.params.id})
            res.json({message:'API Key revoked ', keyId:key.id})
        } catch(err)    {
             next(err)
        }
    }
}