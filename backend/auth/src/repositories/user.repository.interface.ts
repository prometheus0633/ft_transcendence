import type {
    User,
    PublicUser,
    CreateUserData,
    UpdateUserData,
    Role
} from "../types/user.js";

export interface UserRepository {
    createUser(
        data: CreateUserData
    ): Promise<PublicUser>;

    findUserByEmail(
        email: string
    ): Promise<User | null>;

    findUserById(
        id: string
    ): Promise<User | null>;

    emailExists(
        email: string
    ): Promise<boolean>;

    updateUser(
        userId: string,
        data: UpdateUserData
    ): Promise<PublicUser>;

    updatePasswordHash(
        userId: string,
        passwordHash: string
    ): Promise<void>;

    updateUserRole(
        userId: string,
        role: Role
    ): Promise<PublicUser>;
}