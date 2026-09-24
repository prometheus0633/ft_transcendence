import "dotenv/config";
import Fastify, { type FastifyInstance } from "fastify";

import type { UserRepository } from "./repositories/user.repository.interface.js";

import { AuthService } from "./services/auth.service.js";
import { AuthController } from "./controllers/auth.controller.js";
import { authRoutes } from "./routes/auth.routes.js";
import { errorHandler } from "./errors/error.handler.js";

export function buildApp(
    userRepository: UserRepository
): FastifyInstance {

    const app = Fastify({
        logger: true
    });

    app.setErrorHandler(errorHandler);

    const authService =
        new AuthService(userRepository);

    const authController =
        new AuthController(authService);

    authRoutes(
        app,
        authController
    );

    return app;
}