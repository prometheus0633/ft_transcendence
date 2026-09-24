import { RegisterInput } from "../schemas/register.schema";
import { LoginInput } from "../schemas/login.schema";
import { UserRepository } from "../repositories/user.repository.interface";
import { hashPassword, verifyPassword } from "../utils/password";
import { InvalidCredentialsError } from "../errors/invalid-credentials.error";
import { EmailAlreadyExistsError } from "../errors/email-already-exists.error";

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
    ){
        const user = await this.userRepository.findUserByEmail(input.email);
        if (!user)
            throw new InvalidCredentialsError();
        const passwordCorrect = await verifyPassword(input.password, user.passwordHash);
        if (!passwordCorrect)
            throw new InvalidCredentialsError();
        const {
            passwordHash,
            ...publicUser
        } = user;

        return publicUser;
    }
}