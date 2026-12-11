import express from "express";
import mongoose from "mongoose";
import Task from "../models/Task.js";
import Activity from "../models/Activity.js";
import Document from "../models/Document.js";
import { sanitizeInput } from "../middleware/Sanitize.js";
import upload, {
  isDocumentFile,
  MAX_IMAGE_SIZE_BYTES
} from "../middleware/upload.js";
import uploadToCloudinary, {
  deleteFromCloudinary
} from "../utils/cloudinaryUpload.js";
import { protect } from "../middleware/auth.js";
import {
  requireWorkspace,
  requireWorkspaceAdmin
} from "../middleware/workspaceAuth.js";
import {
  createDocumentRecordFromFile,
  serializeDocument
} from "./documentRoutes.js";
import { removeDocumentVectors } from "../services/documentQAService.js";

const router = express.Router();

router.use(protect, requireWorkspace);

const taskFields = [
  "title",
  "description",
  "priority",
  "status",
  "dueDate",
  "assignee"
];

const createAndBroadcastActivity = async (
  req,
  { action, description, taskId = null }
) => {
  const activity = await Activity.create({
    workspace: req.workspace._id,
    user: req.user._id,
    action,
    description,
    task: taskId
  });

  const populatedActivity = await Activity.findById(activity._id)
    .populate("user", "name email")
    .populate("task", "title status");

  const io = req.app.get("io");

  if (io) {
    io.to(`workspace:${req.workspace._id}`).emit(
      "activity:new",
      populatedActivity
    );
  }

  return populatedActivity;
};

// CREATE TASK
router.post("/", sanitizeInput(taskFields), async (req, res, next) => {
  try {
    const task = await Task.create({
      ...req.body,
      workspace: req.workspace._id,
      createdBy: req.user._id
    });

    await createAndBroadcastActivity(req, {
      action: "TASK_CREATED",
      description: `${req.user.name} created task "${task.title}"`,
      taskId: task._id
    });

    res.status(201).json({
      success: true,
      message: "Task created successfully",
      data: task
    });
  } catch (error) {
    next(error);
  }
});

// GET WORKSPACE TASKS
router.get("/", async (req, res, next) => {
  try {
    const tasks = await Task.find({
      workspace: req.workspace._id
    }).sort({ createdAt: -1 });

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

    const task = await Task.findOne({
      _id: req.params.id,
      workspace: req.workspace._id
    });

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

    const task = await Task.findOne({
      _id: req.params.id,
      workspace: req.workspace._id
    });

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found"
      });
    }

    const previousStatus = task.status;
    const previousAssignee = task.assignee;

    Object.assign(task, req.body);
    await task.save();

    let action = "TASK_UPDATED";

    if (task.assignee !== previousAssignee) {
      action = "TASK_ASSIGNED";
    } else if (previousStatus !== "Done" && task.status === "Done") {
      action = "TASK_COMPLETED";
    }

    await createAndBroadcastActivity(req, {
      action,
      description: `${req.user.name} updated task "${task.title}"`,
      taskId: task._id
    });

    res.status(200).json({
      success: true,
      message: "Task updated successfully",
      data: task
    });
  } catch (error) {
    next(error);
  }
});

// DELETE TASK - WORKSPACE ADMIN ONLY
router.delete(
  "/:id",
  requireWorkspaceAdmin,
  async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid task ID"
        });
      }

      const task = await Task.findOne({
        _id: req.params.id,
        workspace: req.workspace._id
      });

      if (!task) {
        return res.status(404).json({
          success: false,
          message: "Task not found"
        });
      }

      const taskDocuments = await Document.find({
        task: task._id,
        workspace: req.workspace._id
      });

      for (const doc of taskDocuments) {
        await removeDocumentVectors({
          documentId: doc._id,
          workspaceId: req.workspace._id,
          previousChunkCount: doc.chunkCount || 0
        });
        if (doc.cloudinaryPublicId) {
          try {
            await deleteFromCloudinary(doc.cloudinaryPublicId, "raw");
          } catch {
            // Do not block task deletion if remote asset cleanup fails
          }
        }
      }

      if (taskDocuments.length > 0) {
        await Document.deleteMany({
          task: task._id,
          workspace: req.workspace._id
        });
      }

      await Task.deleteOne({ _id: task._id });

      await createAndBroadcastActivity(req, {
        action: "TASK_DELETED",
        description: `${req.user.name} deleted task "${task.title}"`
      });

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
router.post(
  "/:id/attachment",
  upload.single("attachment"),
  async (req, res, next) => {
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

      const task = await Task.findOne({
        _id: req.params.id,
        workspace: req.workspace._id
      });

      if (!task) {
        return res.status(404).json({
          success: false,
          message: "Task not found"
        });
      }

      if (isDocumentFile(req.file)) {
        const doc = await createDocumentRecordFromFile({
          file: req.file,
          taskId: task._id,
          workspaceId: req.workspace._id,
          userId: req.user._id
        });

        if (doc.cloudinaryUrl) {
          task.attachment = {
            url: doc.cloudinaryUrl,
            publicId: doc.cloudinaryPublicId
          };
          await task.save();
        }

        return res.status(200).json({
          success: true,
          message: "Task document uploaded successfully",
          attachment: task.attachment,
          document: serializeDocument(doc)
        });
      }

      if (req.file.size > MAX_IMAGE_SIZE_BYTES) {
        return res.status(400).json({
          success: false,
          message: "Image file size cannot exceed 5MB"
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
  }
);

console.log("Workspace-protected task routes registered");

export default router;
