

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
    createdBy: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "User",
  required: true
},

    // Task Attachment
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

const Task = mongoose.model("Task", taskSchema);

export default Task;
