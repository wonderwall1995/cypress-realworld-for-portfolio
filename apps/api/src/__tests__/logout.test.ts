// @vitest-environment node
// Logout with passport 0.6+: logout is asynchronous (it regenerates the session). Destroying the session
// before it finishes crashed the server ("reading 'regenerate'"), so every later request failed.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import session from "express-session";
import passport from "passport";
import { AddressInfo } from "net";
import { Server } from "http";
import authRoutes from "../auth";

let server: Server;
let base = "";

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(
    session({
      secret: "logout-test-secret-logout-test-secret",
      resave: false,
      saveUninitialized: false,
    })
  );
  app.use(passport.initialize());
  app.use(passport.session());
  app.use(authRoutes);
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise((resolve) => server.close(resolve)));

describe("logout", () => {
  it("answers once with a redirect and the server keeps answering afterwards", async () => {
    for (let round = 0; round < 2; round++) {
      const answer = await fetch(`${base}/logout`, { method: "POST", redirect: "manual" });
      expect(answer.status).toBe(302);
      expect(answer.headers.get("location")).toBe("/");
    }
    expect((await fetch(`${base}/checkAuth`)).status).toBe(401);
  });
});
