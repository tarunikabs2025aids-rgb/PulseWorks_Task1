
import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50
    },

    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    },

    role: {
      type: String,
      enum: ["Admin", "Manager", "Employee"],
      default: "Employee"
    }
  },
  {
    timestamps: true,
    strict: "throw"
  }
);

const User = mongoose.model("User", userSchema);

export default User;
