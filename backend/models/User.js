import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 50 },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
    password: { type: String, required: true, minlength: 8, select: false },
    // Public registration always creates Members. Admins are provisioned by the seed script.
    role: { type: String, enum: ["Admin", "Member"], default: "Member", immutable: true }
  },
  { timestamps: true, strict: "throw" }
);

export default mongoose.model("User", userSchema);
