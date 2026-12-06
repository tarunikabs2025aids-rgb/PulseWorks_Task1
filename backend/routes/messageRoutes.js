
import express from "express";
import Message from "../models/Message.js";
import { protect } from "../middleware/auth.js";
import { requireWorkspace } from "../middleware/workspaceAuth.js";

const router = express.Router();

router.use(protect, requireWorkspace);

// GET WORKSPACE CHAT MESSAGES
router.get("/", async (req, res, next) => {
  try {
    const messages = await Message.find({
      workspace: req.workspace._id
    })
      .populate("sender", "name email")
      .sort({ createdAt: 1 })
      .limit(100);

    res.status(200).json({
      success: true,
      message: "Messages retrieved successfully",
      count: messages.length,
      data: messages
    });
  } catch (error) {
    next(error);
  }
});

// SEND CHAT MESSAGE
router.post("/", async (req, res, next) => {
  try {
    const { content } = req.body;

    if (!content || typeof content !== "string" || !content.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message content is required"
      });
    }

    if (content.trim().length > 2000) {
      return res.status(400).json({
        success: false,
        message: "Message cannot exceed 2000 characters"
      });
    }

    const message = await Message.create({
      workspace: req.workspace._id,
      sender: req.user._id,
      content: content.trim()
    });

    const populatedMessage = await Message.findById(message._id)
      .populate("sender", "name email");

    const io = req.app.get("io");

    if (io) {
      io.to(`workspace:${req.workspace._id}`).emit(
        "chat:message",
        populatedMessage
      );
    }

    res.status(201).json({
      success: true,
      message: "Chat message sent successfully",
      data: populatedMessage
    });
  } catch (error) {
    next(error);
  }
});

export default router;
