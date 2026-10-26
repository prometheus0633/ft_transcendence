package com.booking.auth.grpc;

import io.grpc.Server;
import io.grpc.ServerBuilder;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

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
        log.info("Identity gRPC Server started, listening on port {}", port);
    }

    @PreDestroy
    public void stop() {
        if (server != null) {
            log.info("Shutting down Identity gRPC Server on port {}", port);
            server.shutdown();
        }
    }
}

