import { describe, expect, it, jest } from "@jest/globals";
import mongoose from "mongoose";
import request from "supertest";
import app from "../Server.js";
import cloudinary from "../config/cloudinary.js";
import Activity from "../models/Activity.js";
import Task from "../models/Task.js";
import {
  addMemberToWorkspace,
  ensureWorkspaceForAgent,
  registerAndLoginUser
} from "./helpers/testHelpers.js";

describe("Tasks CRUD & Workspace Authorization API (/api/tasks)", () => {
  const validTaskPayload = {
    title: "Implement unit tests",
    description: "Cover authentication and CRUD routes",
    priority: "High",
    status: "To do",
    dueDate: "2026-12-20",
    assignee: "dev@example.com"
  };

  describe("Authentication & Workspace Preconditions", () => {
    it("prevents unauthenticated CRUD requests to task routes", async () => {
      const fakeId = new mongoose.Types.ObjectId().toString();

      const getRes = await request(app).get("/api/tasks");
      const getOneRes = await request(app).get(`/api/tasks/${fakeId}`);
      const postRes = await request(app).post("/api/tasks").send(validTaskPayload);
      const patchRes = await request(app)
        .patch(`/api/tasks/${fakeId}`)
        .send({ status: "Done" });
      const deleteRes = await request(app).delete(`/api/tasks/${fakeId}`);

      for (const res of [getRes, getOneRes, postRes, patchRes, deleteRes]) {
        expect(res.status).toBe(401);
        expect(res.body.success).toBe(false);
      }
    });

    it("returns 404 when authenticated user does not belong to any workspace", async () => {
      const { agent } = await registerAndLoginUser({
        email: "noworkspace@example.com"
      });

      const res = await agent.get("/api/tasks");

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Workspace not found");
    });
  });

  describe("POST /api/tasks", () => {
    it("creates a task with valid data and records an activity entry", async () => {
      const { agent, user } = await registerAndLoginUser({
        name: "Creator",
        email: "creator@example.com"
      });
      const workspace = await ensureWorkspaceForAgent(agent);

      const res = await agent.post("/api/tasks").send(validTaskPayload);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe("Task created successfully");
      expect(res.body.data).toMatchObject({
        title: validTaskPayload.title,
        description: validTaskPayload.description,
        priority: validTaskPayload.priority,
        status: validTaskPayload.status,
        dueDate: validTaskPayload.dueDate,
        assignee: validTaskPayload.assignee,
        workspace: workspace._id,
        createdBy: user.id
      });

      const activities = await Activity.find({ workspace: workspace._id });
      expect(activities).toHaveLength(1);
      expect(activities[0].action).toBe("TASK_CREATED");
    });

    it("sanitizes HTML tags and $ characters from task string fields", async () => {
      const { agent } = await registerAndLoginUser({
        email: "sanitizer@example.com"
      });
      await ensureWorkspaceForAgent(agent);

      const res = await agent.post("/api/tasks").send({
        ...validTaskPayload,
        title: "<script>alert(1)</script> Clean $Title"
      });

      expect(res.status).toBe(201);
      expect(res.body.data.title).toBe("alert(1) Clean Title");
    });

    it("rejects task creation with missing required fields", async () => {
      const { agent } = await registerAndLoginUser({
        email: "missingfields@example.com"
      });
      await ensureWorkspaceForAgent(agent);

      const res = await agent.post("/api/tasks").send({
        title: "Incomplete task"
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Validation failed");
    });

    it("rejects task creation with invalid field values", async () => {
      const { agent } = await registerAndLoginUser({
        email: "invalidvalues@example.com"
      });
      await ensureWorkspaceForAgent(agent);

      const res = await agent.post("/api/tasks").send({
        title: "Ab",
        dueDate: "12-20-2026",
        assignee: "not-an-email",
        priority: "Urgent",
        status: "Archived"
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Validation failed");
    });

    it("rejects task creation containing disallowed extra fields", async () => {
      const { agent } = await registerAndLoginUser({
        email: "extrafields@example.com"
      });
      await ensureWorkspaceForAgent(agent);

      const res = await agent.post("/api/tasks").send({
        ...validTaskPayload,
        workspace: new mongoose.Types.ObjectId().toString()
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Invalid fields provided");
      expect(res.body.fields).toContain("workspace");
    });
  });

  describe("GET /api/tasks and GET /api/tasks/:id", () => {
    it("retrieves all tasks belonging to the authenticated user's workspace", async () => {
      const { agent } = await registerAndLoginUser({
        email: "reader@example.com"
      });
      await ensureWorkspaceForAgent(agent);

      await agent.post("/api/tasks").send({ ...validTaskPayload, title: "First task" });
      await agent.post("/api/tasks").send({ ...validTaskPayload, title: "Second task" });

      const res = await agent.get("/api/tasks");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.count).toBe(2);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.data.map((t) => t.title)).toEqual(
        expect.arrayContaining(["First task", "Second task"])
      );
    });

    it("retrieves a single task by ID", async () => {
      const { agent } = await registerAndLoginUser({
        email: "single@example.com"
      });
      await ensureWorkspaceForAgent(agent);

      const created = await agent.post("/api/tasks").send(validTaskPayload);
      const taskId = created.body.data._id;

      const res = await agent.get(`/api/tasks/${taskId}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data._id).toBe(taskId);
      expect(res.body.data.title).toBe(validTaskPayload.title);
    });

    it("returns 404 for a non-existing task ID and 400 for an invalid ID", async () => {
      const { agent } = await registerAndLoginUser({
        email: "notfound@example.com"
      });
      await ensureWorkspaceForAgent(agent);

      const missingId = new mongoose.Types.ObjectId().toString();
      const missingRes = await agent.get(`/api/tasks/${missingId}`);
      expect(missingRes.status).toBe(404);
      expect(missingRes.body.message).toBe("Task not found");

      const invalidRes = await agent.get("/api/tasks/not-a-valid-id");
      expect(invalidRes.status).toBe(400);
      expect(invalidRes.body.message).toBe("Invalid task ID");
    });
  });

  describe("PATCH /api/tasks/:id", () => {
    it("updates an existing task and records TASK_COMPLETED when status moves to Done", async () => {
      const { agent } = await registerAndLoginUser({
        email: "updater@example.com"
      });
      const workspace = await ensureWorkspaceForAgent(agent);

      const created = await agent.post("/api/tasks").send(validTaskPayload);
      const taskId = created.body.data._id;

      const res = await agent
        .patch(`/api/tasks/${taskId}`)
        .send({ title: "Updated task title", status: "Done" });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe("Task updated successfully");
      expect(res.body.data.title).toBe("Updated task title");
      expect(res.body.data.status).toBe("Done");

      const activities = await Activity.find({
        workspace: workspace._id,
        action: "TASK_COMPLETED"
      });
      expect(activities).toHaveLength(1);
    });

    it("rejects task update with empty body or invalid field values", async () => {
      const { agent } = await registerAndLoginUser({
        email: "badupdate@example.com"
      });
      await ensureWorkspaceForAgent(agent);

      const created = await agent.post("/api/tasks").send(validTaskPayload);
      const taskId = created.body.data._id;

      const emptyRes = await agent.patch(`/api/tasks/${taskId}`).send({});
      expect(emptyRes.status).toBe(400);
      expect(emptyRes.body.message).toBe("No valid update fields provided");

      const invalidStatusRes = await agent
        .patch(`/api/tasks/${taskId}`)
        .send({ status: "InvalidStatus" });
      expect(invalidStatusRes.status).toBe(400);
      expect(invalidStatusRes.body.message).toBe("Validation failed");
    });

    it("returns 404 when updating a non-existing task ID", async () => {
      const { agent } = await registerAndLoginUser({
        email: "updatemissing@example.com"
      });
      await ensureWorkspaceForAgent(agent);

      const missingId = new mongoose.Types.ObjectId().toString();
      const res = await agent
        .patch(`/api/tasks/${missingId}`)
        .send({ title: "New Title" });

      expect(res.status).toBe(404);
      expect(res.body.message).toBe("Task not found");
    });
  });

  describe("DELETE /api/tasks/:id & Role Authorization", () => {
    it("allows a workspace Admin to delete an existing task", async () => {
      const { agent } = await registerAndLoginUser({
        email: "wsadmin@example.com"
      });
      await ensureWorkspaceForAgent(agent);

      const created = await agent.post("/api/tasks").send(validTaskPayload);
      const taskId = created.body.data._id;

      const deleteRes = await agent.delete(`/api/tasks/${taskId}`);
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.success).toBe(true);
      expect(deleteRes.body.message).toBe("Task deleted successfully");

      const found = await Task.findById(taskId);
      expect(found).toBeNull();
    });

    it("prevents a non-Admin workspace Member from deleting a task", async () => {
      const owner = await registerAndLoginUser({
        name: "Owner",
        email: "owner@example.com"
      });
      const workspace = await ensureWorkspaceForAgent(owner.agent);
      const created = await owner.agent.post("/api/tasks").send(validTaskPayload);
      const taskId = created.body.data._id;

      const member = await registerAndLoginUser({
        name: "Member",
        email: "member@example.com"
      });
      await addMemberToWorkspace(workspace._id, member.user.id, "Member");

      const deleteRes = await member.agent.delete(`/api/tasks/${taskId}`);

      expect(deleteRes.status).toBe(403);
      expect(deleteRes.body.success).toBe(false);
      expect(deleteRes.body.message).toBe("Only workspace admins can perform this action");

      const stillExists = await Task.findById(taskId);
      expect(stillExists).not.toBeNull();
    });

    it("returns 404 when deleting a non-existing task ID", async () => {
      const { agent } = await registerAndLoginUser({
        email: "deletemissing@example.com"
      });
      await ensureWorkspaceForAgent(agent);

      const missingId = new mongoose.Types.ObjectId().toString();
      const res = await agent.delete(`/api/tasks/${missingId}`);

      expect(res.status).toBe(404);
      expect(res.body.message).toBe("Task not found");
    });
  });

  describe("Workspace Isolation", () => {
    it("prevents users in one workspace from viewing, modifying, or deleting another workspace's tasks", async () => {
      const userA = await registerAndLoginUser({
        name: "User A",
        email: "usera@example.com"
      });
      await ensureWorkspaceForAgent(userA.agent);
      const created = await userA.agent.post("/api/tasks").send(validTaskPayload);
      const taskIdA = created.body.data._id;

      const userB = await registerAndLoginUser({
        name: "User B",
        email: "userb@example.com"
      });
      await ensureWorkspaceForAgent(userB.agent);

      const listB = await userB.agent.get("/api/tasks");
      expect(listB.status).toBe(200);
      expect(listB.body.count).toBe(0);

      const getB = await userB.agent.get(`/api/tasks/${taskIdA}`);
      expect(getB.status).toBe(404);
      expect(getB.body.message).toBe("Task not found");

      const patchB = await userB.agent
        .patch(`/api/tasks/${taskIdA}`)
        .send({ title: "Hijacked title" });
      expect(patchB.status).toBe(404);
      expect(patchB.body.message).toBe("Task not found");

      const deleteB = await userB.agent.delete(`/api/tasks/${taskIdA}`);
      expect(deleteB.status).toBe(404);
      expect(deleteB.body.message).toBe("Task not found");

      const untouched = await Task.findById(taskIdA);
      expect(untouched.title).toBe(validTaskPayload.title);
    });
  });

  describe("POST /api/tasks/:id/attachment (Mocked Cloudinary)", () => {
    it("uploads a valid image attachment using mocked Cloudinary stream", async () => {
      jest
        .spyOn(cloudinary.uploader, "upload_stream")
        .mockImplementation((_options, callback) => ({
          end: () =>
            callback(null, {
              secure_url: "https://res.cloudinary.com/demo/image/upload/v1/mock.png",
              public_id: "pulseworks/task-attachments/mock"
            })
        }));

      const { agent } = await registerAndLoginUser({
        email: "uploader@example.com"
      });
      await ensureWorkspaceForAgent(agent);

      const created = await agent.post("/api/tasks").send(validTaskPayload);
      const taskId = created.body.data._id;

      const res = await agent
        .post(`/api/tasks/${taskId}/attachment`)
        .attach("attachment", Buffer.from("fake-png-content"), {
          filename: "test.png",
          contentType: "image/png"
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.attachment).toEqual({
        url: "https://res.cloudinary.com/demo/image/upload/v1/mock.png",
        publicId: "pulseworks/task-attachments/mock"
      });
    });

    it("returns 400 when no image file is attached", async () => {
      const { agent } = await registerAndLoginUser({
        email: "nofile@example.com"
      });
      await ensureWorkspaceForAgent(agent);

      const created = await agent.post("/api/tasks").send(validTaskPayload);
      const taskId = created.body.data._id;

      const res = await agent.post(`/api/tasks/${taskId}/attachment`);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Please upload an image");
    });
  });
});
