import Joi from "joi";
import  jwt from "jsonwebtoken";
import { TenantModel } from "../models/tenant.model.js";
import { logger } from "../config/logger.js";
import { ApiKeyModel } from "../models/apikey.model.js";

const registerSchema = Joi.object({
    name : Joi.string().min(2).max(100).required(),
    email: Joi.string().email().required(),
    password:Joi.string().min(8).required()

})


const loginSchema = Joi.object({
    email:Joi.string().email().required(),
    password:Joi.string().required(),
})

const generateToken =(tenant)=>{
    return jwt.sign(
        {id:tenant.id, email:tenant.email , name:tenant.name, plan:tenant.plan},
        process.env.JWT_SECRET,
        {
            expiresIn:process.env.JWT_EXPIRES_IN || '7d' 
        }
    )
}

export const AuthController ={
    async register(req,res,next){
        try{
            const {error , value } = registerSchema.validate(req.body)
            if(error) return res.status(400).json({ error: error.details[0].message })
            const {name , email , password} = value
            const existing = await TenantModel.findByEmail(email);

            if(existing){
                return res.status(409).json({ error: 'Email already registered' })  
            }
            
            const tenant = await TenantModel.create({name , email , password})
            const apiKey = await ApiKeyModel.generate(tenant.id , 'Default key')
            const token = generateToken(tenant)

            logger.info('New Tenant registered',{tenantId:tenant.id , email} )
            res.status(201).json({
                message: 'Tenant registered successfully',
                tenant:{
                    id: tenant.id,
                    name: tenant.name,
                    email: tenant.email,
                    plan : tenant.plan
                },
                token,
                apiKey: {
                    id: apiKey.id,
                    key: apiKey.key,
                    prefix:apiKey.key_prefix,
                    note:'Save this API key - it will not be shown again'
                }
              })
        } catch(err) {
            next(err)
        }

    },
    async login(req , res , next){
        try {
            const { error , value } = loginSchema.validate(req.body)
            if (error) return res.status(400).json({error: error.details[0].message})
            
            const {email , password } =value
            const tenant = await TenantModel.findByEmail(email)
            if(!tenant) {
                return res.status(401).json({error : 'Invalid credentials'})
            }
            const isValid =  await TenantModel.verifyPassword(password , tenant.password_hash)
            if(!isValid){
                return res.status(401).json({error:'Invalid credentials'})
            }

            const token = generateToken(tenant)

            logger.info('Tenant logged in',{ tenantId : tenant.id})
            res.json({
                token,
                tenant:{
                    id:tenant.id,
                    name: tenant.name,
                    email: tenant.email,
                    plan : tenant.plan
                }
            })
        
        }catch (err){
            next(err)
        }
    },
    
    async me(req  , res){
        res.json({tenant: req.tenant})
    }
}
