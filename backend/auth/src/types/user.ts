export type Role = "ADMIN" | "USER" | "GUEST";

export interface User {
    id: string;
    email: string;
    name: string | null;
    role: Role;
    createdAt: Date;
    updatedAt: Date;
    passwordHash: string;
}

export interface UpdateUserData {
    name?: string;
    email?: string;
}


export type PublicUser =
    Omit<User, "passwordHash">;

export interface CreateUserData {
    email: string;
    name?: string;
    passwordHash: string;
}
