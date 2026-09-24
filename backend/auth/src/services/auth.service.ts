import { RegisterInput } from "../schemas/register.schema.js";
import { LoginInput } from "../schemas/login.schema.js";
import { UserRepository } from "../repositories/user.repository.interface.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { InvalidCredentialsError } from "../errors/invalid-credentials.error.js";
import { EmailAlreadyExistsError } from "../errors/email-already-exists.error.js";
import { LoginResult } from "../types/auth.js";
import { PublicUser } from "../types/user.js";
import { createAccessToken } from "../utils/token.js";

export class AuthService{
    constructor(
        private readonly userRepository: UserRepository
    ) {}

    async register(
        input: RegisterInput
    ){
        const exists = await this.userRepository.emailExists(input.email);
        if (exists)
            throw new EmailAlreadyExistsError();

        const passwordHash = await hashPassword(input.password);

        const user = this.userRepository.createUser({
            email: input.email,
            name: input.name,
            passwordHash
        });
        return user;
    }

    async login(
        input: LoginInput
    ): Promise<LoginResult> {
        const user = await this.userRepository.findUserByEmail(input.email);
        if (!user)
            throw new InvalidCredentialsError();
        const passwordCorrect = await verifyPassword(input.password, user.passwordHash);
        if (!passwordCorrect)
            throw new InvalidCredentialsError();
        const publicUser: PublicUser = {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt
        };
        const accessToken = createAccessToken({
            userId: user.id,
            role: user.role
        })
        return {user: publicUser, accessToken};
    }
}