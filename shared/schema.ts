import { z } from "zod";

export const timerSessionSchema = z.object({
  id: z.string(),
  elapsedMs: z.number(),
  status: z.enum(["stopped", "running", "paused"]),
  lastUpdated: z.number(),
});

export type TimerSession = z.infer<typeof timerSessionSchema>;

export const insertTimerSessionSchema = timerSessionSchema.omit({ id: true });
export type InsertTimerSession = z.infer<typeof insertTimerSessionSchema>;
