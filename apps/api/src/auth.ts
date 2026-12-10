import bcrypt from "bcryptjs";
import { closeStreamsOfSession } from "./notification-stream";
import passport from "passport";
import express, { NextFunction, Request, Response } from "express";
import { User } from "@rwa/shared";
import { getUserByUsername, getUserById } from "./user-db";
import { omitPassword } from "./user-response";

const LocalStrategy = require("passport-local").Strategy;
const router = express.Router();

// configure passport for local strategy
passport.use(
  new LocalStrategy(async function (username: string, password: string, done: Function) {
    try {
      const user = await getUserByUsername(username);

      const failureMessage = "Incorrect username or password.";
      if (!user) {
        return done(null, false, { message: failureMessage });
      }

      // validate password
      if (!bcrypt.compareSync(password, user.password)) {
        return done(null, false, { message: failureMessage });
      }

      return done(null, user);
    } catch (err) {
      return done(err);
    }
  })
);

passport.serializeUser(function (user: User, done) {
  done(null, user.id);
});

passport.deserializeUser(async function (id: string, done) {
  try {
    done(null, await getUserById(id));
  } catch (err) {
    done(err);
  }
});

// authentication routes
// passport refuses missing values itself; a number or an object must not reach the database or bcrypt
router.post("/login", (req, res, next) => {
  const values = [req.body?.username, req.body?.password];
  if (values.some((value) => value !== undefined && typeof value !== "string")) {
    return res.status(400).json({ error: "username and password must be text" });
  }
  next();
});
router.post("/login", passport.authenticate("local"), (req: Request, res: Response): void => {
  if (req.body.remember) {
    req.session!.cookie.maxAge = 24 * 60 * 60 * 1000 * 30; // Expire in 30 days
  } else {
    req.session!.cookie.expires = undefined;
  }

  res.send({ user: omitPassword(req.user) });
});

router.post("/logout", (req: Request, res: Response, next: NextFunction): void => {
  closeStreamsOfSession(req.sessionID); // live notification streams of this login end with it
  res.clearCookie("connect.sid");
  // passport 0.6+ logs out asynchronously (it regenerates the session), so destroy the session only after it finishes
  req.logout((err) => {
    if (err) return next(err);
    req.session!.destroy(() => res.redirect("/"));
  });
});

router.get("/checkAuth", (req, res) => {
  /* istanbul ignore next */
  if (!req.user) {
    res.status(401).json({ error: "User is unauthorized" });
  } else {
    res.status(200).json({ user: omitPassword(req.user) });
  }
});

export default router;
