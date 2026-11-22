package com.booking.auth.grpc;

import com.booking.auth.entity.User;
import com.booking.auth.repository.UserRepository;
import com.booking.auth.security.AuthenticatedUser;
import com.booking.auth.security.JwtService;
import com.booking.identity.v1.IdentityServiceGrpc;
import com.booking.identity.v1.ValidateAccessTokenRequest;
import com.booking.identity.v1.ValidateAccessTokenResponse;
import io.grpc.stub.StreamObserver;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Server side of {@code IdentityService.ValidateAccessToken} (see identity.proto).
 * The chat service calls this over gRPC to ask auth whether an access token is valid.
 *
 * <p>Beyond checking the JWT signature, it confirms the user still exists and returns the
 * role currently stored in the database, so deleted accounts and role changes take effect
 * even while an old token has not expired yet.
 */
@Service
public class IdentityGrpcService extends IdentityServiceGrpc.IdentityServiceImplBase {

    private static final Logger log = LoggerFactory.getLogger(IdentityGrpcService.class);

    private static final ValidateAccessTokenResponse INVALID =
            ValidateAccessTokenResponse.newBuilder().setValid(false).build();

    private final JwtService jwtService;
    private final UserRepository userRepository;

    public IdentityGrpcService(JwtService jwtService, UserRepository userRepository) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
    }

    @Override
    public void validateAccessToken(ValidateAccessTokenRequest request,
                                    StreamObserver<ValidateAccessTokenResponse> responseObserver) {
        responseObserver.onNext(validate(request.getAccessToken()));
        responseObserver.onCompleted();
    }

    private ValidateAccessTokenResponse validate(String token) {
        AuthenticatedUser principal;
        try {
            principal = jwtService.parse(token);
        } catch (RuntimeException invalidToken) {
            // Bad signature, wrong issuer, expired or malformed: a normal "no", not a gRPC error.
            log.debug("grpc_validate_token result=invalid reason={}", invalidToken.getMessage());
            return INVALID;
        }

        Optional<User> user = userRepository.findById(principal.id());
        if (user.isEmpty()) {
            log.info("grpc_validate_token result=unknown_user userId={}", principal.id());
            return INVALID;
        }

        User current = user.get();
        return ValidateAccessTokenResponse.newBuilder()
                .setValid(true)
                .setUserId(current.getId().toString())
                .setEmail(current.getEmail())
                .setRole(current.getRole().name())
                .build();
    }
}
