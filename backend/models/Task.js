import mongoose from "mongoose";

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 80
    },

    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ""
    },

    priority: {
      type: String,
      enum: ["Low", "Medium", "High"],
      default: "Medium"
    },

    status: {
      type: String,
      enum: ["To do", "In progress", "Done"],
      default: "To do"
    },

    dueDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/
    },

    assignee: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    },

    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      required: true
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    attachment: {
      url: {
        type: String,
        default: null,
        validate: {
          validator: function (value) {
            return value === null || value.startsWith("https://");
          },
          message: "Attachment URL must use HTTPS"
        }
      },

      publicId: {
        type: String,
        default: null
      }
    }
  },
  {
    timestamps: true,
    strict: "throw"
  }
);

taskSchema.index({ workspace: 1, createdAt: -1 });

const Task = mongoose.model("Task", taskSchema);

export default Task;
