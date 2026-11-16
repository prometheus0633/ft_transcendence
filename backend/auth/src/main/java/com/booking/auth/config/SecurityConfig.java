package com.booking.auth.config;

import com.booking.auth.security.JwtAuthenticationFilter;
import com.booking.auth.security.RestAuthenticationEntryPoint;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import com.booking.auth.security.GoogleAuthenticationSuccessHandler;
import jakarta.servlet.DispatcherType;

/**
 * Stateless security. Public endpoints: the auth entry points and the health
 * probe. Everything else requires a valid Bearer access token, verified by the
 * {@link JwtAuthenticationFilter}.
 *
 * CSRF is disabled because the API is token-based (no cookie-authenticated
 * state-changing requests); the refresh cookie is only read by the explicit
 * /auth/refresh and /auth/logout endpoints.
 */
@Configuration
public class SecurityConfig {
    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final RestAuthenticationEntryPoint authenticationEntryPoint;
    private final GoogleAuthenticationSuccessHandler googleSuccessHandler;

    @org.springframework.beans.factory.annotation.Autowired
    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter,
                          RestAuthenticationEntryPoint authenticationEntryPoint,
                          GoogleAuthenticationSuccessHandler googleSuccessHandler) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.authenticationEntryPoint = authenticationEntryPoint;
        this.googleSuccessHandler = googleSuccessHandler;
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(AbstractHttpConfigurer::disable)
                // The HTTP session exists only to carry the Google OAuth handshake
                // state. The authenticated user must never be stored in it:
                // otherwise the JSESSIONID cookie alone signs a browser in,
                // outlives logout and overrides the next user's access token.
                .sessionManagement(session ->
                        session.sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED))
                .securityContext(context -> context.securityContextRepository(
                        new org.springframework.security.web.context
                                .RequestAttributeSecurityContextRepository()))
                .authorizeHttpRequests(auth -> auth
                        // Let error dispatches reach /error so real 4xx/5xx statuses survive.
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers("/error").permitAll()
                        .requestMatchers(HttpMethod.POST,
                                "/api/auth/register",
                                "/api/auth/login",
                                "/api/auth/refresh",
                                "/api/auth/logout",
                                "/api/auth/recovery",
                                "/api/auth/reset-password",
                                "/api/auth/account-deletion/confirm",
                                "/api/auth/google/**").permitAll()
                        .requestMatchers(HttpMethod.GET,
                                "/api/auth/google/authorize",
                                "/oauth2/**",
                                "/login/oauth2/**").permitAll()
                        .requestMatchers("/actuator/health", "/actuator/health/**", "/actuator/info").permitAll()
                        // Served only on the unpublished management port (9001) for Prometheus.
                        .requestMatchers("/actuator/prometheus").permitAll()
                        // Service-to-service lookup; authenticated by X-Service-Secret in the controller.
                        .requestMatchers(HttpMethod.GET, "/internal/users/ids").permitAll()
                        // User administration is for administrators only (moderators excluded).
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        .anyRequest().authenticated())
                .exceptionHandling(ex -> ex.authenticationEntryPoint(authenticationEntryPoint))
                .oauth2Login(oauth -> oauth.successHandler(googleSuccessHandler))
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }
}
