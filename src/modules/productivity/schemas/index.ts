import { z } from "zod";

/** Module 6 - schémas de validation productivité. */

const dateTimeString = z.string().datetime({ offset: true }).nullable().optional();

export const taskInputSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(5000).optional(),
  status: z.enum(["todo", "doing", "done"]).optional(),
  priority: z.enum(["low", "medium", "high"]).optional(),
  dueAt: dateTimeString,
  recurrence: z.enum(["none", "daily", "weekly", "monthly"]).optional(),
  noteId: z.string().nullable().optional(),
  position: z.number().int().min(0).optional(),
});

export const taskPatchSchema = taskInputSchema.partial();

export const habitInputSchema = z.object({
  name: z.string().min(1).max(120),
  icon: z.string().max(16).nullable().optional(),
});

export const habitPatchSchema = habitInputSchema.partial();

export const habitCheckSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checked: z.boolean(),
});

export const goalInputSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(5000).optional(),
  target: z.number().nullable().optional(),
  progress: z.number().min(0).optional(),
  unit: z.string().max(40).optional(),
  deadline: dateTimeString,
  status: z.enum(["active", "done"]).optional(),
});

export const goalPatchSchema = goalInputSchema.partial();

export const bookmarkInputSchema = z.object({
  url: z.string().url().max(2048),
  title: z.string().max(300).optional(),
  description: z.string().max(2000).optional(),
  kind: z.enum(["bookmark", "reading"]).optional(),
});

export const bookmarkPatchSchema = bookmarkInputSchema.partial().extend({
  read: z.boolean().optional(),
});
