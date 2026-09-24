import { describe, it, expect, beforeEach } from "vitest";

import { buildApp } from "../app.js";
import { FakeUserRepository } from "../repositories/fake-user.repository.js";

describe("Auth routes", () => {
    let repository: FakeUserRepository;

    beforeEach(() => {
        repository = new FakeUserRepository();
    });

    it("should register a new user", async () => {
        const app = buildApp(repository);

        const response = await app.inject({
            method: "POST",
            url: "/register",
            payload: {
                email: "oumaima@example.com",
                password: "password123",
                name: "Oumaima"
            }
        });

        expect(response.statusCode).toBe(201);

        const body = response.json();

        expect(body.email).toBe("oumaima@example.com");
        expect(body.name).toBe("Oumaima");
        expect(body.role).toBe("USER");

        expect(body.passwordHash).toBeUndefined();

        await app.close();
    });

    it("should login with valid credentials", async () => {
        const app = buildApp(repository);

        await app.inject({
            method: "POST",
            url: "/register",
            payload: {
                email: "oumaima@example.com",
                password: "password123",
                name: "Oumaima"
            }
        });

        const response = await app.inject({
            method: "POST",
            url: "/login",
            payload: {
                email: "oumaima@example.com",
                password: "password123"
            }
        });

        expect(response.statusCode).toBe(200);

        const body = response.json();

        expect(body.user.email).toBe(
            "oumaima@example.com"
        );

        expect(body.user.passwordHash)
            .toBeUndefined();

        expect(typeof body.accessToken)
            .toBe("string");

        await app.close();
    });

    it("should reject login with wrong password", async () => {
        const app = buildApp(repository);

        await app.inject({
            method: "POST",
            url: "/register",
            payload: {
                email: "oumaima@example.com",
                password: "password123"
            }
        });

        const response = await app.inject({
            method: "POST",
            url: "/login",
            payload: {
                email: "oumaima@example.com",
                password: "wrongpassword"
            }
        });

        expect(response.statusCode).toBe(401);

        const body = response.json();

        expect(body.error).toBe(
            "Invalid email or password"
        );

        await app.close();
    });

    it("should reject login when user does not exist", async () => {
        const app = buildApp(repository);

        const response = await app.inject({
            method: "POST",
            url: "/login",
            payload: {
                email: "unknown@example.com",
                password: "password123"
            }
        });

        expect(response.statusCode).toBe(401);

        expect(response.json().error)
            .toBe("Invalid email or password");

        await app.close();
    });

    it("should reject duplicate registration", async () => {
        const app = buildApp(repository);

        const user = {
            email: "oumaima@example.com",
            password: "password123",
            name: "Oumaima"
        };

        const firstResponse = await app.inject({
            method: "POST",
            url: "/register",
            payload: user
        });

        expect(firstResponse.statusCode).toBe(201);

        const secondResponse = await app.inject({
            method: "POST",
            url: "/register",
            payload: user
        });

        expect(secondResponse.statusCode).toBe(409);

        await app.close();
    });

    it("should reject invalid register input", async () => {
        const app = buildApp(repository);

        const response = await app.inject({
            method: "POST",
            url: "/register",
            payload: {
                email: "not-an-email",
                password: "123"
            }
        });

        expect(response.statusCode).toBe(400);

        await app.close();
    });
});