import Workspace from "../models/Workspace.js";

export const requireWorkspace = async (req, res, next) => {
  try {
    const workspace = await Workspace.findOne({
      $or: [
        { owner: req.user._id },
        { "members.user": req.user._id }
      ]
    }).sort({ createdAt: 1 });

    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found"
      });
    }

    const membership = workspace.members.find(
      (member) => member.user.toString() === req.user._id.toString()
    );

    req.workspace = workspace;
    req.workspaceRole =
      workspace.owner.toString() === req.user._id.toString()
        ? "Admin"
        : membership?.role;

    if (!req.workspaceRole) {
      return res.status(403).json({
        success: false,
        message: "You are not a workspace member"
      });
    }

    next();
  } catch (error) {
    next(error);
  }
};

export const requireWorkspaceAdmin = (req, res, next) => {
  if (req.workspaceRole !== "Admin") {
    return res.status(403).json({
      success: false,
      message: "Only workspace admins can perform this action"
    });
  }

  next();
};
