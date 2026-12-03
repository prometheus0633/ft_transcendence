package com.booking.auth.grpc;

import io.grpc.Server;
import io.grpc.ServerBuilder;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Starts the gRPC server next to the HTTP server. HTTP keeps serving on 8081; gRPC listens on
 * {@code auth.grpc.port} (9091 by default) and is only reachable inside the Docker network.
 */
@Component
public class IdentityGrpcServer {

    private static final Logger log = LoggerFactory.getLogger(IdentityGrpcServer.class);

    private final IdentityGrpcService identityGrpcService;
    private final int port;
    private Server server;

    public IdentityGrpcServer(IdentityGrpcService identityGrpcService,
                              @Value("${auth.grpc.port:9091}") int port) {
        this.identityGrpcService = identityGrpcService;
        this.port = port;
    }

    @PostConstruct
    public void start() throws IOException {
        server = ServerBuilder.forPort(port)
                .addService(identityGrpcService)
                .build()
                .start();
        log.info("grpc_server_started port={}", server.getPort());
    }

    @PreDestroy
    public void stop() throws InterruptedException {
        if (server != null) {
            log.info("grpc_server_stopping port={}", port);
            server.shutdown();
            if (!server.awaitTermination(5, TimeUnit.SECONDS)) {
                server.shutdownNow();
            }
        }
    }
}
