import { z } from "zod";

export const registerSchema = z.object({
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(8),
    name: z.string().min(2).max(100).optional(),
});

export type RegisterInput =
    z.infer<typeof registerSchema>;
