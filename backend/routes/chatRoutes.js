import express from "express";
import ChatMessage, { buildConversationId } from "../models/ChatMessage.js";

const router = express.Router();

const isValidChatUserId = (value) =>
  typeof value === "string" && /^[a-zA-Z0-9_-]{3,64}$/.test(value.trim());

// GET ONLINE USERS + PREVIOUS CONVERSATION PARTNERS
router.get("/users", async (req, res, next) => {
  try {
    const { userId } = req.query;
    const onlineUsersMap = req.app.get("chatOnlineUsers");
    const onlineUsers = onlineUsersMap
      ? Array.from(onlineUsersMap.values()).map((entry) => ({
          userId: entry.userId,
          displayName: entry.displayName,
          email: entry.email || "",
          socketId: entry.primarySocketId,
          siteOrigin: entry.siteOrigin,
          online: true,
          connectedAt: entry.connectedAt
        }))
      : [];

    const onlineById = new Map(onlineUsers.map((u) => [u.userId, u]));
    const peers = [...onlineUsers];

    if (isValidChatUserId(userId)) {
      const cleanUserId = userId.trim();
      const recentMessages = await ChatMessage.find({
        $or: [{ senderId: cleanUserId }, { recipientId: cleanUserId }]
      })
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();

      const seenOfflinePeers = new Set();

      for (const msg of recentMessages) {
        const peerId =
          msg.senderId === cleanUserId ? msg.recipientId : msg.senderId;

        if (!peerId || peerId === cleanUserId) continue;

        if (onlineById.has(peerId)) {
          const existing = onlineById.get(peerId);
          if (!existing.lastMessageAt) {
            existing.lastMessage = msg.text;
            existing.lastMessageAt = msg.createdAt;
          }
          continue;
        }

        if (!seenOfflinePeers.has(peerId)) {
          seenOfflinePeers.add(peerId);
          const peerName =
            msg.senderId === cleanUserId
              ? `User (${peerId.slice(-6)})`
              : msg.senderName || `User (${peerId.slice(-6)})`;
          const peerEmail =
            msg.senderId === cleanUserId ? "" : msg.senderEmail || "";

          peers.push({
            userId: peerId,
            displayName: peerName,
            email: peerEmail,
            socketId: "",
            siteOrigin: "",
            online: false,
            lastMessage: msg.text,
            lastMessageAt: msg.createdAt
          });
        }
      }
    }

    res.status(200).json({
      success: true,
      count: peers.length,
      data: peers
    });
  } catch (error) {
    next(error);
  }
});

// GET 1-TO-1 CHAT MESSAGE HISTORY BETWEEN TWO USER IDS
router.get("/messages", async (req, res, next) => {
  try {
    const { userId, peerId } = req.query;

    if (!isValidChatUserId(userId) || !isValidChatUserId(peerId)) {
      return res.status(400).json({
        success: false,
        message: "Valid userId and peerId are required"
      });
    }

    const conversationId = buildConversationId(userId, peerId);
    const messages = await ChatMessage.find({ conversationId })
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();

    res.status(200).json({
      success: true,
      conversationId,
      count: messages.length,
      data: messages
    });
  } catch (error) {
    next(error);
  }
});

export default router;
