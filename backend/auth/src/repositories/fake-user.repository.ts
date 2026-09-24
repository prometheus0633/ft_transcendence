import { randomUUID } from "node:crypto";

import type { UserRepository } from "./user.repository.interface.js";

import type {
    User,
    PublicUser,
    CreateUserData,
    UpdateUserData,
    Role
} from "../types/user.js";

export class FakeUserRepository implements UserRepository {
    private users: User[] = [];

    async createUser(
        data: CreateUserData
    ): Promise<PublicUser> {
        const now = new Date();

        const user: User = {
            id: randomUUID(),
            email: data.email,
            name: data.name ?? null,
            passwordHash: data.passwordHash,
            role: "USER",
            createdAt: now,
            updatedAt: now
        };

        this.users.push(user);

        return this.toPublicUser(user);
    }

    async findUserByEmail(
        email: string
    ): Promise<User | null> {
        return (
            this.users.find(
                user => user.email === email
            ) ?? null
        );
    }

    async findUserById(
        id: string
    ): Promise<User | null> {
        return (
            this.users.find(
                user => user.id === id
            ) ?? null
        );
    }

    async emailExists(
        email: string
    ): Promise<boolean> {
        return this.users.some(
            user => user.email === email
        );
    }

    async updateUser(
        userId: string,
        data: UpdateUserData
    ): Promise<PublicUser> {
        const user = this.users.find(
            user => user.id === userId
        );

        if (!user) {
            throw new Error("User not found");
        }

        if (data.name !== undefined) {
            user.name = data.name;
        }

        if (data.email !== undefined) {
            user.email = data.email;
        }

        user.updatedAt = new Date();

        return this.toPublicUser(user);
    }

    async updatePasswordHash(
        userId: string,
        passwordHash: string
    ): Promise<void> {
        const user = this.users.find(
            user => user.id === userId
        );

        if (!user) {
            throw new Error("User not found");
        }

        user.passwordHash = passwordHash;
        user.updatedAt = new Date();
    }

    async updateUserRole(
        userId: string,
        role: Role
    ): Promise<PublicUser> {
        const user = this.users.find(
            user => user.id === userId
        );

        if (!user) {
            throw new Error("User not found");
        }

        user.role = role;
        user.updatedAt = new Date();

        return this.toPublicUser(user);
    }

    private toPublicUser(
        user: User
    ): PublicUser {
        return {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt
        };
    }
}