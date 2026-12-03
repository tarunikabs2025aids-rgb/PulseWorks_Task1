
import express from "express";
import mongoose from "mongoose";
import Task from "../models/Task.js";
import { sanitizeInput } from "../middleware/sanitize.js";
import upload from "../middleware/upload.js";
import uploadToCloudinary from "../utils/cloudinaryUpload.js";
import { protect, authorize } from "../middleware/auth.js";



const router = express.Router();
// PROTECT ALL TASK ROUTES
router.use(protect);
const taskFields = [
  "title",
  "description",
  "priority",
  "status",
  "dueDate",
  "assignee"
];

// CREATE TASK
router.post("/", sanitizeInput(taskFields), async (req, res, next) => {
  try {
    const task = await Task.create(req.body);

    res.status(201).json({
      success: true,
      message: "Task created successfully",
      data: task
    });
  } catch (error) {
    next(error);
  }
});

// GET ALL TASKS
router.get("/", async (req, res, next) => {
  try {
    const tasks = await Task.find().sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: tasks.length,
      data: tasks
    });
  } catch (error) {
    next(error);
  }
});

// GET SINGLE TASK
router.get("/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID"
      });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found"
      });
    }

    res.status(200).json({
      success: true,
      data: task
    });
  } catch (error) {
    next(error);
  }
});

// UPDATE TASK
router.patch("/:id", sanitizeInput(taskFields), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID"
      });
    }

    if (Object.keys(req.body).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid update fields provided"
      });
    }

    const task = await Task.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      {
        new: true,
        runValidators: true
      }
    );

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found"
      });
    }

    res.status(200).json({
      success: true,
      message: "Task updated successfully",
      data: task
    });
  } catch (error) {
    next(error);
  }
});

// DELETE TASK
// DELETE TASK - ADMIN ONLY
router.delete(
  "/:id",
  protect,
  authorize("Admin"),
  async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid task ID"
        });
      }

      const task = await Task.findByIdAndDelete(req.params.id);

      if (!task) {
        return res.status(404).json({
          success: false,
          message: "Task not found"
        });
      }

      res.status(200).json({
        success: true,
        message: "Task deleted successfully"
      });
    } catch (error) {
      next(error);
    }
  }
);

// UPLOAD TASK ATTACHMENT
router.post("/:id/attachment", upload.single("attachment"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Task ID"
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload an image"
      });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found"
      });
    }

    const uploadedImage = await uploadToCloudinary(req.file.buffer);

    task.attachment = {
      url: uploadedImage.url,
      publicId: uploadedImage.publicId
    };

    await task.save();

    res.status(200).json({
      success: true,
      message: "Task attachment uploaded successfully",
      attachment: task.attachment
    });
  } catch (error) {
    next(error);
  }
});

console.log("Attachment route registered");

export default router;
