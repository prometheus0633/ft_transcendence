import type { Role } from "./user";

export interface RegisterInput {
    email: string;
    password: string;
    name?: string;
}

export interface LoginInput {
    email: string;
    password: string;
}

export interface TokenPayload {
    userId: string;
    role: Role;
}
