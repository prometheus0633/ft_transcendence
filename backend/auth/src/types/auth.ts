import type { Role } from "./user";

export interface TokenPayload {
    userId: string;
    role: Role;
}
