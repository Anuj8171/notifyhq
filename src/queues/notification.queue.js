import { Queue } from "bullmq";

const connection = {
    host : process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379
}

const notificationQueue = new Queue('notification',{
    connection,
    defaultJobOptions:{
        attempts:3,
        backoff:{
            type: 'exponential',
            delay: 2000
        },
        removeOnComplete:100,
        removeOnFail:500
    }
})

notificationQueue.on('error' , (err)=>{
    console.error('queue error:', err)
})

export { notificationQueue};