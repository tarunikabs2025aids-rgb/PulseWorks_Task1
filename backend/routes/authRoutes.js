import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();
const ONE_DAY = 24 * 60 * 60 * 1000;
const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: ONE_DAY };
const publicUser = user => ({ id: user._id, name: user.name, email: user.email, role: user.role });

router.post("/register", async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (![name, email, password].every(value => typeof value === "string" && value.trim())) {
      return res.status(400).json({ success: false, message: "Name, email and password are required" });
    }
    if (name.trim().length < 2 || name.trim().length > 50) return res.status(400).json({ success: false, message: "Name must be between 2 and 50 characters" });
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) return res.status(400).json({ success: false, message: "Please provide a valid email address" });
    if (password.length < 8) return res.status(400).json({ success: false, message: "Password must contain at least 8 characters" });
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) return res.status(409).json({ success: false, message: "Email already registered" });
    const user = await User.create({ name: name.trim(), email: normalizedEmail, password: await bcrypt.hash(password, 12), role: "Member" });
    return res.status(201).json({ success: true, message: "Registration successful. Please log in.", data: publicUser(user) });
  } catch (error) { return next(error); }
});

router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) return res.status(400).json({ success: false, message: "Email and password are required" });
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+password");
    if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).json({ success: false, message: "Invalid email or password" });
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error("JWT_SECRET must be configured with at least 32 characters");
    const token = jwt.sign({ id: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: "1d" });
    res.cookie("token", token, cookieOptions);
    return res.status(200).json({ success: true, message: "Login successful", token, data: publicUser(user) });
  } catch (error) { return next(error); }
});

router.get("/me", protect, (req, res) => res.json({ success: true, data: publicUser(req.user) }));
router.post("/logout", (req, res) => {
  res.clearCookie("token", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" });
  return res.status(200).json({ success: true, message: "Logged out successfully" });
});

export default router;
