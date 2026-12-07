import { Router } from "express";
import rateLimit from "express-rate-limit";
import { usernameLookupSchema } from "@rab/shared-validation";
import { adminMiddleware } from "../../middlewares/adminMiddleware.js";
import { authMiddleware } from "../../middlewares/authMiddleware.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import {
  getMeController,
  resolveUsernameController,
  verifySessionController,
} from "./auth.controller.js";

export const authRouter: Router = Router();

const usernameLookupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
});

authRouter.post(
  "/username-lookup",
  usernameLookupLimiter,
  validateBody(usernameLookupSchema),
  resolveUsernameController,
);
authRouter.post("/verify", authMiddleware, adminMiddleware, verifySessionController);
authRouter.get("/me", authMiddleware, adminMiddleware, getMeController);
