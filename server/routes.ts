import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertTimerSessionSchema } from "@shared/schema";

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/session", async (_req, res) => {
    try {
      const session = await storage.getCurrentSession();
      res.json(session || null);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch session" });
    }
  });

  app.post("/api/session", async (req, res) => {
    try {
      const validatedData = insertTimerSessionSchema.parse(req.body);
      const session = await storage.updateSession(validatedData);
      res.json(session);
    } catch (error) {
      res.status(400).json({ error: "Invalid session data" });
    }
  });

  app.delete("/api/session", async (_req, res) => {
    try {
      await storage.clearSession();
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to clear session" });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
