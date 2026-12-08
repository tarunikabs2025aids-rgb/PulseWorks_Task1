import request from "supertest";
import bcrypt from "bcryptjs";
import app from "../../Server.js";
import User from "../../models/User.js";
import Workspace from "../../models/Workspace.js";

export const registerAndLoginUser = async ({
  name = "Test User",
  email = "testuser@example.com",
  password = "Password123!"
} = {}) => {
  const agent = request.agent(app);

  const registerRes = await agent.post("/api/auth/register").send({
    name,
    email,
    password
  });

  if (registerRes.status !== 201) {
    throw new Error(
      `Failed to register test user (${registerRes.status}): ${JSON.stringify(registerRes.body)}`
    );
  }

  const loginRes = await agent.post("/api/auth/login").send({
    email,
    password
  });

  if (loginRes.status !== 200) {
    throw new Error(
      `Failed to log in test user (${loginRes.status}): ${JSON.stringify(loginRes.body)}`
    );
  }

  return {
    agent,
    user: loginRes.body.data,
    token: loginRes.body.token,
    cookies: loginRes.headers["set-cookie"]
  };
};

export const createAdminAndLogin = async ({
  name = "Admin User",
  email = "admin@example.com",
  password = "AdminPassword123!"
} = {}) => {
  const hashedPassword = await bcrypt.hash(password, 10);
  await User.create({
    name,
    email,
    password: hashedPassword,
    role: "Admin"
  });

  const agent = request.agent(app);
  const loginRes = await agent.post("/api/auth/login").send({
    email,
    password
  });

  if (loginRes.status !== 200) {
    throw new Error(
      `Failed to log in admin user (${loginRes.status}): ${JSON.stringify(loginRes.body)}`
    );
  }

  return {
    agent,
    user: loginRes.body.data,
    token: loginRes.body.token,
    cookies: loginRes.headers["set-cookie"]
  };
};

export const ensureWorkspaceForAgent = async (agent) => {
  const res = await agent.get("/api/workspaces");
  if (res.status !== 200) {
    throw new Error(
      `Failed to create/fetch workspace (${res.status}): ${JSON.stringify(res.body)}`
    );
  }
  return res.body.data;
};

export const addMemberToWorkspace = async (workspaceId, userId, role = "Member") => {
  return Workspace.findByIdAndUpdate(
    workspaceId,
    {
      $push: {
        members: { user: userId, role }
      }
    },
    { new: true }
  );
};
