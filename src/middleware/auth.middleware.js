import { logger } from "../config/logger.js";
import { ApiKeyModel } from "../models/apikey.model.js";
import jwt from "jsonwebtoken";

const authenticateJWT = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({ error: "Missing or invalid Authorization header" });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.tenant = decoded;
    next();
  } catch (err) {
    logger.warn("JWT verification failed", { error: err.message });
    return res.status(401).json({ error: "Invalid or expired token" });
  }
};

const authenticationApiKey = async (req, res, next) => {
  const apiKey = req.headers["x-api-key"];

  if (!apiKey) {
    return res.status(401).json({ error: "Missing X-API-Key header" });
  }

  try {
    const tenant = await ApiKeyModel.validate(apiKey);

    if (!tenant) {
      return res.status(401).json({ error: "Invalid API key" });
    }

    req.tenant = tenant;
    next();
  } catch (err) {
    logger.error("API key validation error", { error: err.message });
    return res.status(500).json({ error: "Authentication error" });
  }
};

export { authenticateJWT, authenticationApiKey };