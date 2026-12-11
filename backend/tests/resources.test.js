import { describe, expect, it } from "@jest/globals";
import mongoose from "mongoose";
import request from "supertest";
import app from "../server.js";
import User from "../models/User.js";
import Workspace from "../models/Workspace.js";
import {
  createAdminAndLogin,
  ensureWorkspaceForAgent,
  registerAndLoginUser
} from "./helpers/testHelpers.js";

describe("Workspaces, Activities & Admin User CRUD API", () => {
  describe("GET /api/workspaces", () => {
    it("rejects unauthenticated workspace requests", async () => {
      const res = await request(app).get("/api/workspaces");
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("auto-creates a workspace on first access and returns the same workspace subsequently", async () => {
      const { agent, user } = await registerAndLoginUser({
        name: "Workspace Owner",
        email: "wsowner@example.com"
      });

      const firstRes = await agent.get("/api/workspaces");
      expect(firstRes.status).toBe(200);
      expect(firstRes.body.success).toBe(true);
      expect(firstRes.body.data.owner).toBe(user.id);
      expect(firstRes.body.data.name).toBe("Workspace Owner's Workspace");

      const secondRes = await agent.get("/api/workspaces");
      expect(secondRes.status).toBe(200);
      expect(secondRes.body.data._id).toBe(firstRes.body.data._id);
    });

    it("does not create duplicate workspaces under concurrent requests", async () => {
      const { agent, user } = await registerAndLoginUser({
        name: "Concurrent Owner",
        email: "concurrent-ws@example.com"
      });

      const [res1, res2, res3] = await Promise.all([
        agent.get("/api/workspaces"),
        agent.get("/api/workspaces"),
        agent.get("/api/workspaces")
      ]);

      expect(res1.status).toBe(200);
      expect(res2.status).toBe(200);
      expect(res3.status).toBe(200);
      expect(res2.body.data._id).toBe(res1.body.data._id);
      expect(res3.body.data._id).toBe(res1.body.data._id);

      const count = await Workspace.countDocuments({ owner: user.id });
      expect(count).toBe(1);
    });
  });

  describe("GET /api/activities", () => {
    it("returns workspace-scoped activities and isolates them from other workspaces", async () => {
      const userA = await registerAndLoginUser({
        name: "Alpha",
        email: "alpha@example.com"
      });
      await ensureWorkspaceForAgent(userA.agent);
      await userA.agent.post("/api/tasks").send({
        title: "Alpha Task",
        dueDate: "2026-12-25",
        assignee: "alpha@example.com"
      });

      const userB = await registerAndLoginUser({
        name: "Beta",
        email: "beta@example.com"
      });
      await ensureWorkspaceForAgent(userB.agent);

      const alphaActivities = await userA.agent.get("/api/activities");
      expect(alphaActivities.status).toBe(200);
      expect(alphaActivities.body.count).toBe(1);
      expect(alphaActivities.body.data[0].action).toBe("TASK_CREATED");

      const betaActivities = await userB.agent.get("/api/activities");
      expect(betaActivities.status).toBe(200);
      expect(betaActivities.body.count).toBe(0);
    });
  });

  describe("Admin User CRUD (/api/users)", () => {
    it("forbids non-Admin users from accessing /api/users", async () => {
      const member = await registerAndLoginUser({
        name: "Regular Member",
        email: "regular@example.com"
      });

      const res = await member.agent.get("/api/users");
      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Forbidden: insufficient role permissions");
    });

    it("allows Admin to list, read, update, and delete another user", async () => {
      const admin = await createAdminAndLogin();
      const target = await registerAndLoginUser({
        name: "Target Member",
        email: "target@example.com"
      });

      const listRes = await admin.agent.get("/api/users");
      expect(listRes.status).toBe(200);
      expect(listRes.body.count).toBe(2);
      expect(listRes.body.data.every((u) => u.password === undefined)).toBe(true);

      const getRes = await admin.agent.get(`/api/users/${target.user.id}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.data.email).toBe("target@example.com");

      const updateRes = await admin.agent
        .patch(`/api/users/${target.user.id}`)
        .send({ name: "Updated Target" });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.name).toBe("Updated Target");

      const emptyUpdateRes = await admin.agent
        .patch(`/api/users/${target.user.id}`)
        .send({});
      expect(emptyUpdateRes.status).toBe(400);

      const deleteRes = await admin.agent.delete(`/api/users/${target.user.id}`);
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.message).toBe("User deleted successfully");

      const deletedUser = await User.findById(target.user.id);
      expect(deletedUser).toBeNull();
    });

    it("prevents Admin from deleting their own account and handles missing user IDs", async () => {
      const admin = await createAdminAndLogin();

      const selfDeleteRes = await admin.agent.delete(`/api/users/${admin.user.id}`);
      expect(selfDeleteRes.status).toBe(400);
      expect(selfDeleteRes.body.message).toBe("Admin cannot delete their own account");

      const missingId = new mongoose.Types.ObjectId().toString();
      const missingRes = await admin.agent.get(`/api/users/${missingId}`);
      expect(missingRes.status).toBe(404);
      expect(missingRes.body.message).toBe("User not found");
    });
  });
});
