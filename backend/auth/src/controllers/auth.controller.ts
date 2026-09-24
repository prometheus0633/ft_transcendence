import {FastifyRequest , FastifyReply} from "fastify";
import { AuthService } from "../services/auth.service.js";
import { registerSchema } from "../schemas/register.schema.js";
import { loginSchema } from "../schemas/login.schema.js";

export class AuthController {
    constructor(
        private readonly authService: AuthService
    ) {}
    async register(
        request: FastifyRequest<{Body: unknown}>,
        reply: FastifyReply
    ) {
        const input = registerSchema.parse(request.body);

        const user = await this.authService.register(input);
        return reply.code(201).send(user);
    }
    async login(
        request: FastifyRequest<{Body: unknown}>,
        reply: FastifyReply
    ) {
        const input = loginSchema.parse(request.body);

        const loginResult = await this.authService.login(input);
        return reply.code(200).send(loginResult);
    }
}