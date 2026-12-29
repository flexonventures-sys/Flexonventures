// Types of the generated engine bundle (flexon-frontend/server/engine.ts). Only what the API uses.
export type Db = Record<string, unknown> & { sessions: Record<string, unknown>; runtime: { codeRequests: { id: string; channel: string; destination: string; code: string }[] } };
export type Session = { role: "player" | "owner" | "referee" | "organiser"; userId: string | null; teamIds: string[]; court: number | null; displayName: string };
export type Result = { ok: true; data: unknown } | { ok: false; error: { code: string; message: string; field?: string; params?: Record<string, unknown> } };
export interface Delivery { requestId: string; channel: "whatsapp" | "sms" | "email"; destination: string; code: string }
export interface CallOutcome { result: Result; changed: boolean; events: { channel: string; event: unknown }[]; sessionKey: string | null; deliveries: Delivery[] }
export function installHooks(hooks: { hashPin(court: number, pin: string): string; newCode(): string; origin: string }): void;
export function runCall(store: { db: Db }, input: { method: string; input: unknown; sessionKey: string | null; origin: string; now?: number }): CallOutcome;
export function hears(channel: string, session: Session | null): boolean;
export function sessionOf(db: Db, key: string | null, now?: number): Session | null;
export function toCells(db: Db): Map<string, unknown>;
export function initialDb(organisers: { email: string; name: string }[], now?: number): Db;
export function methodKind(method: string): 'read' | 'write';
export function builderKnowledge(): string;
export function finishGuide(reply: string, input: { messages: readonly { text: string }[]; attachment?: { text?: string } | null }): { text: string; plan: unknown; sport: string | null };
