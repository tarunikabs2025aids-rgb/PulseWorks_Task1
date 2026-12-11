import express from "express";
import helmet from "helmet";
import cors from "cors";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import { createServer } from "http";
import { Server } from "socket.io";

import connectDB from "./config/db.js";
import taskRoutes from "./routes/taskRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import workspaceRoutes from "./routes/workspaceRoutes.js";
import activityRoutes from "./routes/activityRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import documentRoutes from "./routes/documentRoutes.js";
import socketAuth from "./middleware/socketAuth.js";
import { registerChatNamespace } from "./socket/chatHandler.js";
import Workspace from "./models/Workspace.js";

import {
  notFound,
  errorHandler
} from "./middleware/errorMiddleware.js";

if (process.env.NODE_ENV !== "test") {
  dotenv.config();
}

const app = express();
app.set("trust proxy", 1);
const httpServer = createServer(app);

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET is required and must contain at least 32 characters");
}

const normalizeOrigin = (value) => value.trim().replace(/\/+$/, "");
const CLIENT_URL =
  process.env.CLIENT_URL ||
  process.env.FRONTEND_URL ||
  "http://localhost:5173";
const EXTRA_ORIGINS = [
  process.env.FRONTEND_URL || "",
  ...(process.env.CLIENT_URLS || "").split(",")
]
  .map(normalizeOrigin)
  .filter(Boolean);

const ALLOWED_ORIGINS = new Set([normalizeOrigin(CLIENT_URL), ...EXTRA_ORIGINS]);
const DEV_LOCALHOST_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

const corsOriginValidator = (origin, callback) => {
  if (!origin) return callback(null, true);
  if (ALLOWED_ORIGINS.has(origin)) return callback(null, true);
  if (process.env.NODE_ENV !== "production" && DEV_LOCALHOST_ORIGIN.test(origin)) {
    return callback(null, true);
  }
  return callback(new Error("CORS origin not allowed"));
};

const io = new Server(httpServer, {
  cors: {
    origin: corsOriginValidator,
    methods: ["GET", "POST"],
    credentials: true
  }
});

app.set("io", io);

app.use(helmet());

app.use(
  cors({
    origin: corsOriginValidator,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true
  })
);

app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to PulseWorks Backend API"
  });
});

app.use("/api/tasks", taskRoutes);
app.use("/api/users", userRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/workspaces", workspaceRoutes);
app.use("/api/activities", activityRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/documents", documentRoutes);

app.use(notFound);
app.use(errorHandler);

registerChatNamespace(io, app);

io.use(socketAuth);

io.on("connection", async (socket) => {
  try {
    console.log("Authenticated user connected:", socket.user._id);

    const workspace = await Workspace.findOne({
      $or: [
        { owner: socket.user._id },
        { "members.user": socket.user._id }
      ]
    });

    if (workspace) {
      const room = `workspace:${workspace._id}`;
      await socket.join(room);

      socket.emit("workspace:joined", {
        workspaceId: workspace._id
      });

      console.log(`User joined workspace room: ${room}`);
    }

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.user._id);
    });
  } catch (error) {
    console.error("Workspace socket join failed:", error.message);
    socket.disconnect(true);
  }
});

const PORT = process.env.PORT || 5001;

const startServer = async () => {
  try {
    await connectDB();

    httpServer.on("error", (error) => {
      if (error.code === "EADDRINUSE") {
        console.error(
          `Port ${PORT} is already in use. Stop the existing process on port ${PORT} or change PORT in backend/.env.`
        );
      } else {
        console.error("HTTP server error:", error.message);
      }
      process.exit(1);
    });

    httpServer.listen(PORT, "0.0.0.0", () => {
      console.log(`PulseWorks API running on http://0.0.0.0:${PORT}`);
      console.log("Socket.io server is ready");
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

if (process.env.NODE_ENV !== "test") {
  startServer();
}

export { app, httpServer, io, startServer };
export default app;
