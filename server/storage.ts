import { type TimerSession, type InsertTimerSession } from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  getCurrentSession(): Promise<TimerSession | undefined>;
  updateSession(session: InsertTimerSession): Promise<TimerSession>;
  clearSession(): Promise<void>;
}

export class MemStorage implements IStorage {
  private currentSession: TimerSession | undefined;

  constructor() {
    this.currentSession = undefined;
  }

  async getCurrentSession(): Promise<TimerSession | undefined> {
    return this.currentSession;
  }

  async updateSession(insertSession: InsertTimerSession): Promise<TimerSession> {
    const id = this.currentSession?.id || randomUUID();
    const session: TimerSession = { ...insertSession, id };
    this.currentSession = session;
    return session;
  }

  async clearSession(): Promise<void> {
    this.currentSession = undefined;
  }
}

export const storage = new MemStorage();
