package com.booking.chat.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "chat")
public record ChatProperties(String jwtSecret, String jwtIssuer, long ticketTtlSeconds,
                             String authGrpcTarget) {
}
