import {FastifyRequest , FastifyReply} from "fastify";
import { AuthService } from "../services/auth.service";
import { registerSchema } from "../schemas/register.schema";
import { loginSchema } from "../schemas/login.schema";

export class AuthController {
    constructor(
        private readonly authService: AuthService
    ) {}
    async register(
        request: FastifyRequest<{Body: unknown}>,
        reply: FastifyReply
    ) {
        const result = registerSchema.safeParse(request.body);

        if (!result.success)
        {
            return reply.code(400).send({
                error: "Invalid request",
                details: result.error.flatten()
            })
        }

        const user = await this.authService.register(result.data);
        return reply.code(201).send(user);
    }
    async login(
        request: FastifyRequest<{Body: unknown}>,
        reply: FastifyReply
    ) {
        const result = loginSchema.safeParse(request.body);

        if (!result.success)
        {
            return reply.code(400).send({
                error: "Invalid request",
                details: result.error.flatten()
            })
        }

        const loginResult = await this.authService.login(result.data);
        return reply.code(200).send(loginResult);
    }
}