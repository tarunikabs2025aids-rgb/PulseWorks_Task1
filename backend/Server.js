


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
import socketAuth from "./middleware/socketAuth.js";
import Workspace from "./models/Workspace.js";

import {
  notFound,
  errorHandler
} from "./middleware/errorMiddleware.js";

dotenv.config();

const app = express();
const httpServer = createServer(app);

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET is required and must contain at least 32 characters");
}

const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5173";

const io = new Server(httpServer, {
  cors: {
    origin: CLIENT_URL,
    methods: ["GET", "POST"],
    credentials: true
  }
});

app.set("io", io);

app.use(helmet());

app.use(
  cors({
    origin: CLIENT_URL,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type"],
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

app.use(notFound);
app.use(errorHandler);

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

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();

    httpServer.listen(PORT, () => {
      console.log(`PulseWorks API running on http://localhost:${PORT}`);
      console.log("Socket.io server is ready");
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();





