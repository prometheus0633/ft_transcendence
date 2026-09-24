import type { Role } from "./user";
import type { PublicUser } from "./user";

export interface TokenPayload {
    userId: string;
    role: Role;
}

export interface LoginResult {
    user: PublicUser;
    accessToken: string;
}