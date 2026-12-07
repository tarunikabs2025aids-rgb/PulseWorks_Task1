import jwt from "jsonwebtoken";
import User from "../models/User.js";

const extractSocketToken = (socket) => {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === "string" && authToken.trim()) {
    return authToken.trim();
  }

  const cookieHeader = socket.handshake.headers.cookie;
  if (!cookieHeader) return "";

  const cookies = Object.fromEntries(
    cookieHeader.split(";").map((cookie) => {
      const [name, ...value] = cookie.trim().split("=");
      return [name, decodeURIComponent(value.join("="))];
    })
  );

  return cookies.token || "";
};

const socketAuth = async (socket, next) => {
  try {
    const token = extractSocketToken(socket);

    if (!token) {
      return next(new Error("Authentication token missing"));
    }

    if (!process.env.JWT_SECRET) {
      return next(new Error("JWT_SECRET is not configured"));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      return next(new Error("User account not found"));
    }

    socket.user = user;

    next();
  } catch (error) {
    next(new Error("Invalid or expired authentication token"));
  }
};

export default socketAuth;
