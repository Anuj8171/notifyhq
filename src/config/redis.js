import { createClient } from "redis";

export const client =  createClient(
    {
        socket:{
            host : process.env.REDIS_HOST||'localhost',
            port: process.env.REDIS_PORT||6379,
        }
    }

)

client.on('error',(err)=>console.error('Redis error:',err))
client.on('connect',()=> console.log('Redis connectd'))


export const connect = async ()=>{
    if(!client.isOpen){
        await client.connect()
    }
}
 export const get = async(key)=>{
    const value = await client.get(key)
    return value ? JSON.parse(value):null
 }
 export const set= async(key ,value ,ttlSeconds=3600)=>{
    await client.set(key, JSON.stringify(value),{EX:ttlSeconds})
 }
 export const del =async(key)=>{
    await client.del(key)
 }
