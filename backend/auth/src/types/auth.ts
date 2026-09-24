import type { Role } from "./user.js";
import type { PublicUser } from "./user.js";

export interface TokenPayload {
    userId: string;
    role: Role;
}

export interface LoginResult {
    user: PublicUser;
    accessToken: string;
}