import { FastifyRequest , FastifyReply , FastifyError} from "fastify";
import { AppError } from "./app.error.js";
import { ZodError } from "zod";

export function errorHandler(
    error: FastifyError | Error,
    request: FastifyRequest,
    reply: FastifyReply
){
    if (error instanceof ZodError){
        return reply.code(400).send({
            error: "Invalid request",
            details: error.flatten()
        });
    }

    if (error instanceof AppError){
        return reply.code(error.statusCode).send({
            error: error.message
        });
    }

    request.log.error(error.message);
    return reply.code(500).send({
          error: "Internal Server Error"
    });
}