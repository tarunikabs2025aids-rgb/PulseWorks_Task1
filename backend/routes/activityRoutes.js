import express from "express";
import Activity from "../models/Activity.js";
import Workspace from "../models/Workspace.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

router.use(protect);

// GET WORKSPACE ACTIVITIES
router.get("/", async (req, res, next) => {
  try {
    const workspace = await Workspace.findOne({
      $or: [
        { owner: req.user._id },
        { "members.user": req.user._id }
      ]
    });

    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found"
      });
    }

    const activities = await Activity.find({
      workspace: workspace._id
    })
      .populate("user", "name email")
      .populate("task", "title status")
      .sort({ createdAt: -1 })
      .limit(50);

    res.status(200).json({
      success: true,
      message: "Activities retrieved successfully",
      count: activities.length,
      data: activities
    });
  } catch (error) {
    next(error);
  }
});

export default router;
