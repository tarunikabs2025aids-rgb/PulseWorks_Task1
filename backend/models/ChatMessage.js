import mongoose from "mongoose";

const chatMessageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: String,
      required: true,
      index: true,
      trim: true
    },
    senderId: {
      type: String,
      required: true,
      index: true,
      trim: true,
      maxlength: 64
    },
    senderName: {
      type: String,
      trim: true,
      maxlength: 60,
      default: "Guest"
    },
    senderEmail: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ""
    },
    senderSocketId: {
      type: String,
      trim: true,
      default: ""
    },
    recipientId: {
      type: String,
      required: true,
      index: true,
      trim: true,
      maxlength: 64
    },
    recipientSocketId: {
      type: String,
      trim: true,
      default: ""
    },
    text: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 2000
    }
  },
  {
    timestamps: true
  }
);

chatMessageSchema.index({ conversationId: 1, createdAt: 1 });

export const buildConversationId = (userA, userB) => {
  return [String(userA).trim(), String(userB).trim()].sort().join("__");
};

const ChatMessage = mongoose.model("ChatMessage", chatMessageSchema);

export default ChatMessage;
