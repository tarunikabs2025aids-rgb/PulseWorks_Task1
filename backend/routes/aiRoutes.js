

import express from "express";
import { protect } from "../middleware/auth.js";
import aiRateLimit from "../middleware/aiRateLimit.js";

const router = express.Router();

router.post(
  "/summarize",
  protect,
  aiRateLimit,
  async (req, res, next) => {
    try {
      const { title, description } = req.body;

      if (!title || typeof title !== "string" || !title.trim()) {
        return res.status(400).json({
          success: false,
          message: "Task title is required"
        });
      }

      if (!process.env.OPENROUTER_API_KEY) {
        return res.status(500).json({
          success: false,
          message: "AI API key is not configured"
        });
      }

      const prompt = `
Summarize this task in simple language.

Title: ${title}
Description: ${description || "No description"}

Provide:
1. Short summary
2. Main objective
3. Important action items
`;

      const response = await fetch(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: process.env.OPENROUTER_MODEL || "openrouter/free",
            messages: [
              {
                role: "user",
                content: prompt
              }
            ]
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        return res.status(502).json({
          success: false,
          message: "AI service request failed"
        });
      }

      const summary = data.choices?.[0]?.message?.content;

      if (!summary) {
        return res.status(502).json({
          success: false,
          message: "AI did not return a summary"
        });
      }

      return res.status(200).json({
        success: true,
        message: "Task summarized successfully",
        data: { summary }
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
