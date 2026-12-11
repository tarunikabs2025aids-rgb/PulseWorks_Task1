
import rateLimit from "express-rate-limit";

const aiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number.parseInt(process.env.AI_RATE_LIMIT_MAX || "10", 10),

  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    message: "Too many AI requests. Please try again after 15 minutes."
  }
});

export default aiRateLimit;
