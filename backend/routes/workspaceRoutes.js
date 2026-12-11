import express from "express";
import Workspace from "../models/Workspace.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();
const pendingWorkspaceCreations = new Map();

export const findOrCreateWorkspaceForUser = async (user) => {
  const userId = user._id.toString();

  const existing = await Workspace.findOne({
    $or: [{ owner: user._id }, { "members.user": user._id }]
  }).sort({ createdAt: 1 });

  if (existing) {
    return existing;
  }

  if (pendingWorkspaceCreations.has(userId)) {
    return pendingWorkspaceCreations.get(userId);
  }

  const creationPromise = (async () => {
    const rechecked = await Workspace.findOne({
      $or: [{ owner: user._id }, { "members.user": user._id }]
    }).sort({ createdAt: 1 });

    if (rechecked) {
      return rechecked;
    }

    return Workspace.create({
      name: `${user.name}'s Workspace`,
      owner: user._id,
      members: [
        {
          user: user._id,
          role: "Admin"
        }
      ]
    });
  })();

  pendingWorkspaceCreations.set(userId, creationPromise);

  try {
    return await creationPromise;
  } finally {
    pendingWorkspaceCreations.delete(userId);
  }
};

router.use(protect);

// GET OR CREATE USER WORKSPACE
router.get("/", async (req, res, next) => {
  try {
    const workspace = await findOrCreateWorkspaceForUser(req.user);

    res.status(200).json({
      success: true,
      message: "Workspace retrieved successfully",
      data: workspace
    });
  } catch (error) {
    next(error);
  }
});

export default router;
