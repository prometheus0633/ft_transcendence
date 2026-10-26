package com.booking.auth.grpc;

import com.booking.auth.entity.User;
import com.booking.auth.repository.UserRepository;
import com.booking.auth.security.AuthenticatedUser;
import com.booking.auth.security.JwtService;
import com.booking.identity.v1.*;
import io.grpc.stub.StreamObserver;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class IdentityGrpcService extends IdentityServiceGrpc.IdentityServiceImplBase {
    private static final Logger log = LoggerFactory.getLogger(IdentityGrpcService.class);

    private final JwtService jwtService;
    private final UserRepository userRepository;

    public IdentityGrpcService(JwtService jwtService, UserRepository userRepository) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
    }

    @Override
    public void validateAccessToken(ValidateAccessTokenRequest request,
                                    StreamObserver<ValidateAccessTokenResponse> responseObserver) {
        try {
            AuthenticatedUser principal = jwtService.parse(request.getAccessToken());
            Optional<User> userOpt = userRepository.findById(principal.id());
            String displayName = userOpt.map(User::getDisplayName).orElse("");

            responseObserver.onNext(ValidateAccessTokenResponse.newBuilder()
                    .setValid(true)
                    .setUserId(principal.id().toString())
                    .setEmail(principal.email())
                    .setDisplayName(displayName)
                    .setRole(principal.role())
                    .build());
        } catch (Exception e) {
            log.debug("Token validation failed via gRPC: {}", e.getMessage());
            responseObserver.onNext(ValidateAccessTokenResponse.newBuilder()
                    .setValid(false)
                    .build());
        }
        responseObserver.onCompleted();
    }

    @Override
    public void getUserByDisplayName(GetUserByDisplayNameRequest request,
                                     StreamObserver<UserResponse> responseObserver) {
        String name = request.getDisplayName() != null ? request.getDisplayName().trim() : "";
        Optional<User> userOpt = userRepository.findByDisplayNameIgnoreCase(name);

        if (userOpt.isPresent()) {
            User u = userOpt.get();
            responseObserver.onNext(toUserResponse(u));
        } else {
            responseObserver.onNext(UserResponse.newBuilder().setFound(false).build());
        }
        responseObserver.onCompleted();
    }

    @Override
    public void getUserById(GetUserByIdRequest request,
                            StreamObserver<UserResponse> responseObserver) {
        try {
            UUID id = UUID.fromString(request.getUserId());
            Optional<User> userOpt = userRepository.findById(id);

            if (userOpt.isPresent()) {
                responseObserver.onNext(toUserResponse(userOpt.get()));
            } else {
                responseObserver.onNext(UserResponse.newBuilder().setFound(false).build());
            }
        } catch (IllegalArgumentException e) {
            responseObserver.onNext(UserResponse.newBuilder().setFound(false).build());
        }
        responseObserver.onCompleted();
    }

    private UserResponse toUserResponse(User u) {
        return UserResponse.newBuilder()
                .setFound(true)
                .setUserId(u.getId().toString())
                .setEmail(u.getEmail())
                .setDisplayName(u.getDisplayName())
                .setAvatarUrl(u.getAvatarUrl() != null ? u.getAvatarUrl() : "")
                .setRole(u.getRole().name())
                .build();
    }
}
