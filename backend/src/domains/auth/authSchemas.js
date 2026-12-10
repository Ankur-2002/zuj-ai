import { z } from "zod";

export const emailSchema = z.string().email();

export const verifyOtpSchema = z.object({
  email: z.string().email(),
  code: z.string().length(6).regex(/^\d+$/),
});