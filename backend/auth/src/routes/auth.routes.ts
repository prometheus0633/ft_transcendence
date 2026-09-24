import type { FastifyInstance } from "fastify";
import type { AuthController } from "../controllers/auth.controller.js";

export async function authRoutes(
    app: FastifyInstance,
    controller: AuthController
) {
    app.post(
        "/register",
        controller.register.bind(controller)
    );

    app.post(
        "/login",
        controller.login.bind(controller)
    );
}