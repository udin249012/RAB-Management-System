import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { adminMiddleware } from "../../middlewares/adminMiddleware.js";
import { authMiddleware } from "../../middlewares/authMiddleware.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import { sendSuccess } from "../../utils/apiResponse.js";
import { aiChatService } from "./aiChat.service.js";

const aiChatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1, "Pesan tidak boleh kosong").max(4000),
      }),
    )
    .min(1)
    .max(20),
  projectId: z.string().trim().max(128).optional(),
});

const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "Terlalu banyak permintaan ke Asisten AI. Coba lagi beberapa menit lagi.",
    },
  },
});

export const aiChatRouter: Router = Router();

aiChatRouter.use(authMiddleware, adminMiddleware);

aiChatRouter.get("/status", (_req, res) => {
  sendSuccess(res, aiChatService.getStatus());
});

aiChatRouter.post("/message", aiRateLimiter, validateBody(aiChatRequestSchema), async (req, res, next) => {
  try {
    const result = await aiChatService.sendMessage(req.body);
    sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
});
