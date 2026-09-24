import { buildApp } from "./app.js";
import { FakeUserRepository } from "./repositories/fake-user.repository.js";

const repository =
    new FakeUserRepository();

const app =
    buildApp(repository);

try {
    await app.listen({
        port: 3000,
        host: "0.0.0.0"
    });
} catch (error) {
    app.log.error(error);
    process.exit(1);
}