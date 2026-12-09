import { describe, expect, it } from "@jest/globals";
import request from "supertest";
import app from "../server.js";
import User from "../models/User.js";

describe("Authentication API (/api/auth)", () => {
  const validUser = {
    name: "Alice Johnson",
    email: "alice@example.com",
    password: "StrongPassword123!"
  };

  describe("POST /api/auth/register", () => {
    it("registers a new user with valid data and defaults role to Member", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send(validUser);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe("Registration successful. Please log in.");
      expect(res.body.data).toMatchObject({
        name: validUser.name,
        email: validUser.email,
        role: "Member"
      });
      expect(res.body.data.id).toBeDefined();
      expect(res.body.data.password).toBeUndefined();

      const savedUser = await User.findOne({ email: validUser.email }).select("+password");
      expect(savedUser).not.toBeNull();
      expect(savedUser.password).not.toBe(validUser.password);
    });

    it("ignores attempted Admin role injection during public registration", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({ ...validUser, role: "Admin" });

      expect(res.status).toBe(201);
      expect(res.body.data.role).toBe("Member");
    });

    it("rejects registration when required fields are missing", async () => {
      const missingPassword = await request(app)
        .post("/api/auth/register")
        .send({ name: "Alice", email: "alice@example.com" });

      expect(missingPassword.status).toBe(400);
      expect(missingPassword.body.success).toBe(false);
      expect(missingPassword.body.message).toBe("Name, email and password are required");

      const blankName = await request(app)
        .post("/api/auth/register")
        .send({ name: "   ", email: "alice@example.com", password: "StrongPassword123!" });

      expect(blankName.status).toBe(400);
      expect(blankName.body.success).toBe(false);
    });

    it("rejects registration with an invalid email format", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({ ...validUser, email: "invalid-email-format" });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Please provide a valid email address");
    });

    it("rejects registration with a password shorter than 8 characters", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({ ...validUser, password: "short" });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Password must contain at least 8 characters");
    });

    it("rejects duplicate email registration (case-insensitive)", async () => {
      await request(app).post("/api/auth/register").send(validUser);

      const duplicateRes = await request(app)
        .post("/api/auth/register")
        .send({ ...validUser, email: "ALICE@EXAMPLE.COM" });

      expect(duplicateRes.status).toBe(409);
      expect(duplicateRes.body.success).toBe(false);
      expect(duplicateRes.body.message).toBe("Email already registered");
    });
  });

  describe("POST /api/auth/login", () => {
    it("logs in with valid credentials and sets an HttpOnly JWT cookie", async () => {
      await request(app).post("/api/auth/register").send(validUser);

      const res = await request(app)
        .post("/api/auth/login")
        .send({ email: validUser.email, password: validUser.password });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe("Login successful");
      expect(typeof res.body.token).toBe("string");
      expect(res.body.data).toMatchObject({
        name: validUser.name,
        email: validUser.email,
        role: "Member"
      });

      const setCookie = res.headers["set-cookie"];
      expect(Array.isArray(setCookie)).toBe(true);
      expect(setCookie.some((cookie) => cookie.startsWith("token="))).toBe(true);
      expect(setCookie.some((cookie) => cookie.includes("HttpOnly"))).toBe(true);
    });

    it("rejects login with an incorrect password", async () => {
      await request(app).post("/api/auth/register").send(validUser);

      const res = await request(app)
        .post("/api/auth/login")
        .send({ email: validUser.email, password: "WrongPassword999!" });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Invalid email or password");
      expect(res.headers["set-cookie"]).toBeUndefined();
    });

    it("rejects login with a non-existing email", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ email: "nobody@example.com", password: "StrongPassword123!" });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Invalid email or password");
    });

    it("rejects login when email or password is missing", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ email: validUser.email });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Email and password are required");
    });
  });

  describe("GET /api/auth/me", () => {
    it("blocks unauthenticated requests to the protected route", async () => {
      const res = await request(app).get("/api/auth/me");

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Not authorized: token missing");
    });

    it("rejects invalid or tampered JWT tokens", async () => {
      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", "Bearer invalid.jwt.token");

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Invalid or expired token");
    });

    it("returns the authenticated user profile using the auth cookie", async () => {
      const agent = request.agent(app);
      await agent.post("/api/auth/register").send(validUser);
      await agent.post("/api/auth/login").send({
        email: validUser.email,
        password: validUser.password
      });

      const res = await agent.get("/api/auth/me");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toMatchObject({
        name: validUser.name,
        email: validUser.email,
        role: "Member"
      });
    });

    it("returns the authenticated user profile using a Bearer token", async () => {
      await request(app).post("/api/auth/register").send(validUser);
      const loginRes = await request(app).post("/api/auth/login").send({
        email: validUser.email,
        password: validUser.password
      });

      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${loginRes.body.token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.email).toBe(validUser.email);
    });
  });

  describe("POST /api/auth/logout", () => {
    it("clears the authentication cookie and prevents subsequent cookie-based access", async () => {
      const agent = request.agent(app);
      await agent.post("/api/auth/register").send(validUser);
      await agent.post("/api/auth/login").send({
        email: validUser.email,
        password: validUser.password
      });

      const beforeLogout = await agent.get("/api/auth/me");
      expect(beforeLogout.status).toBe(200);

      const logoutRes = await agent.post("/api/auth/logout");
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.success).toBe(true);
      expect(logoutRes.body.message).toBe("Logged out successfully");

      const setCookie = logoutRes.headers["set-cookie"] || [];
      expect(setCookie.some((cookie) => cookie.startsWith("token=;"))).toBe(true);

      const afterLogout = await agent.get("/api/auth/me");
      expect(afterLogout.status).toBe(401);
      expect(afterLogout.body.success).toBe(false);
    });
  });
});
