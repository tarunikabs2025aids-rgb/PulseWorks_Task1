import ChatMessage, { buildConversationId } from "../models/ChatMessage.js";

const isValidUserId = (value) =>
  typeof value === "string" && /^[a-zA-Z0-9_-]{3,64}$/.test(value.trim());

const sanitizeText = (value, maxLength = 2000) =>
  typeof value === "string" ? value.trim().slice(0, maxLength) : "";

const serializeOnlineUsers = (onlineUsers) =>
  Array.from(onlineUsers.values()).map((entry) => ({
    userId: entry.userId,
    displayName: entry.displayName,
    email: entry.email,
    socketId: entry.primarySocketId,
    siteOrigin: entry.siteOrigin,
    online: true,
    connectedAt: entry.connectedAt
  }));

export const registerChatNamespace = (io, app) => {
  const chatIo = io.of("/chat");
  const onlineUsers = new Map();

  app.set("chatOnlineUsers", onlineUsers);

  const broadcastUsers = () => {
    chatIo.emit("chat:users", serializeOnlineUsers(onlineUsers));
  };

  chatIo.use((socket, next) => {
    const rawUserId = socket.handshake.auth?.userId;

    if (!isValidUserId(rawUserId)) {
      return next(new Error("Valid chat userId is required"));
    }

    const userId = rawUserId.trim();
    const displayName =
      sanitizeText(socket.handshake.auth?.displayName, 60) ||
      `User ${userId.slice(-6).toUpperCase()}`;
    const email =
      sanitizeText(socket.handshake.auth?.email, 120) ||
      `${userId}@pulseworks.chat`;
    const siteOrigin =
      sanitizeText(
        socket.handshake.auth?.siteOrigin || socket.handshake.headers.origin,
        120
      ) || "Unknown site";

    socket.chatUser = {
      userId,
      displayName,
      email,
      siteOrigin
    };

    next();
  });

  chatIo.on("connection", async (socket) => {
    const { userId, displayName, email, siteOrigin } = socket.chatUser;
    const personalRoom = `user:${userId}`;

    await socket.join(personalRoom);

    const existing = onlineUsers.get(userId);
    if (existing) {
      existing.socketIds.add(socket.id);
      existing.primarySocketId = socket.id;
      existing.displayName = displayName;
      existing.email = email;
      existing.siteOrigin = siteOrigin;
    } else {
      onlineUsers.set(userId, {
        userId,
        displayName,
        email,
        siteOrigin,
        socketIds: new Set([socket.id]),
        primarySocketId: socket.id,
        connectedAt: new Date().toISOString()
      });
    }

    socket.emit("chat:registered", {
      userId,
      displayName,
      email,
      siteOrigin,
      socketId: socket.id
    });

    broadcastUsers();

    socket.on("chat:updateProfile", (payload = {}) => {
      const nextName = sanitizeText(payload.displayName, 60);
      const nextEmail = sanitizeText(payload.email, 120);

      if (nextName) {
        socket.chatUser.displayName = nextName;
      }
      if (nextEmail) {
        socket.chatUser.email = nextEmail;
      }

      const entry = onlineUsers.get(userId);
      if (entry) {
        entry.displayName = socket.chatUser.displayName;
        entry.email = socket.chatUser.email;
      }

      socket.emit("chat:registered", {
        userId,
        displayName: socket.chatUser.displayName,
        email: socket.chatUser.email,
        siteOrigin: socket.chatUser.siteOrigin,
        socketId: socket.id
      });

      broadcastUsers();
    });

    socket.on("chat:send", async (payload = {}, ack) => {
      try {
        const toUserId = sanitizeText(payload.toUserId, 64);
        const text = sanitizeText(payload.text, 2000);

        if (!isValidUserId(toUserId)) {
          return ack?.({ success: false, message: "Invalid recipient user ID" });
        }

        if (toUserId === userId) {
          return ack?.({
            success: false,
            message: "Choose a different user ID to start a 1-to-1 chat"
          });
        }

        if (!text) {
          return ack?.({ success: false, message: "Message cannot be empty" });
        }

        const recipientEntry = onlineUsers.get(toUserId);
        const conversationId = buildConversationId(userId, toUserId);

        const saved = await ChatMessage.create({
          conversationId,
          senderId: userId,
          senderName: socket.chatUser.displayName,
          senderEmail: socket.chatUser.email,
          senderSocketId: socket.id,
          recipientId: toUserId,
          recipientSocketId: recipientEntry?.primarySocketId || "",
          text
        });

        const messagePayload = {
          _id: saved._id.toString(),
          conversationId: saved.conversationId,
          senderId: saved.senderId,
          senderName: saved.senderName,
          senderEmail: saved.senderEmail,
          senderSocketId: saved.senderSocketId,
          recipientId: saved.recipientId,
          recipientSocketId: saved.recipientSocketId,
          text: saved.text,
          createdAt: saved.createdAt
        };

        // Deliver privately to recipient's user room and sender's room
        chatIo.to(`user:${toUserId}`).emit("chat:message", messagePayload);
        chatIo.to(`user:${userId}`).emit("chat:message", messagePayload);

        ack?.({ success: true, data: messagePayload });
      } catch (error) {
        console.error("Chat message error:", error.message);
        ack?.({ success: false, message: "Failed to send message" });
      }
    });

    socket.on("chat:typing", (payload = {}) => {
      const toUserId = sanitizeText(payload.toUserId, 64);
      if (!isValidUserId(toUserId) || toUserId === userId) return;

      chatIo.to(`user:${toUserId}`).emit("chat:typing", {
        fromUserId: userId,
        displayName: socket.chatUser.displayName,
        isTyping: Boolean(payload.isTyping)
      });
    });

    socket.on("disconnect", () => {
      const entry = onlineUsers.get(userId);
      if (entry) {
        entry.socketIds.delete(socket.id);
        if (entry.socketIds.size === 0) {
          onlineUsers.delete(userId);
        } else {
          const remaining = Array.from(entry.socketIds);
          entry.primarySocketId = remaining[remaining.length - 1];
        }
      }

      broadcastUsers();
    });
  });

  return chatIo;
};
