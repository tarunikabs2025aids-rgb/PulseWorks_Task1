import express from "express";
import Workspace from "../models/Workspace.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

router.use(protect);

// GET OR CREATE USER WORKSPACE
router.get("/", async (req, res, next) => {
  try {
    let workspace = await Workspace.findOne({
      owner: req.user._id
    });

    if (!workspace) {
      workspace = await Workspace.findOne({
        "members.user": req.user._id
      });
    }

    if (!workspace) {
      workspace = await Workspace.create({
        name: `${req.user.name}'s Workspace`,
        owner: req.user._id,
        members: [
          {
            user: req.user._id,
            role: "Admin"
          }
        ]
      });
    }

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
