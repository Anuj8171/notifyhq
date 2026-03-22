import { logger } from "../config/logger.js"

const errorHandler = (err , req , res , next)=>{
    logger.error('Unhandled error', {
    error: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
    tenantId: req.tenant?.id
  })
  if(err.name === 'ValidationError'){
    return res.status(400).json({
        error: 'Validation Failed',
        details: err.details?.map(d => d.message)
    })
  }
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({ error: 'Invalid token' })
  }

  if (err.code === '23505') {
    return res.status(409).json({ error: 'Resource already exists' })
  }

  if (err.code === '23503') {
    return res.status(400).json({ error: 'Referenced resource not found' })
  }
  const statusCode = err.statusCode || 500
  const message = process.env.Node_ENV === 'production'
  ? 'Internal server error'
  : err.message
  res.status(statusCode).json({error : message})
}


const notFound = (req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` })
}

const validate = (schema)=>(req , res , next)=>{
    const {error , value} = schema.validate(req.body, {abortEarly: false})
    if (error) {
        return res.status(400).json({
        error: 'Validation failed',
        details: error.details.map(d => d.message)
        })
    }

    req.body = value
    next()

}


export { errorHandler , notFound , validate}