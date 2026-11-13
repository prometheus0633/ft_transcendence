package com.micro_service.property.service;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.client.RestClient;

/**
 * Pushes listing changes to the real-time gateway (chat service), which
 * forwards them over WebSocket to the host, admins and, when the public
 * catalogue changes, every connected user. Events are
 * sent only after the transaction commits, on a small background pool with
 * short timeouts: a slow or absent gateway never delays or fails a booking
 * (clients also re-sync on reconnect).
 */
@Component
public class LiveEventPublisher {
    private static final Logger log = LoggerFactory.getLogger(LiveEventPublisher.class);

    private final RestClient client;
    private final String secret;
    private final ThreadPoolExecutor executor = new ThreadPoolExecutor(
            1, 2, 30, TimeUnit.SECONDS, new ArrayBlockingQueue<>(200),
            runnable -> {
                Thread thread = new Thread(runnable, "live-events");
                thread.setDaemon(true);
                return thread;
            },
            (runnable, pool) -> log.warn("live_event_dropped reason=queue_full"));

    public LiveEventPublisher(
                              @Value("${live-events.base-url}") String baseUrl,
                              @Value("${live-events.secret}") String secret) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(1));
        factory.setReadTimeout(Duration.ofSeconds(2));
        this.client = RestClient.builder().baseUrl(baseUrl).requestFactory(factory).build();
        this.secret = secret;
    }

    private static final List<String> MODERATION = List.of("ADMIN", "MODERATOR");

    /**
     * property.created / updated / deleted / submitted / approved / rejected /
     * unpublished / image_added / image_removed / availability_added /
     * availability_removed. The owner always gets it; moderators and admins
     * when it concerns moderation; every connected client (live refresh only,
     * not stored) when the public catalogue changed.
     */
    public void propertyEvent(String action, com.micro_service.property.entity.Property property,
                              boolean moderation, boolean catalogueChanged) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("propertyId", property.getId());
        data.put("ownerId", property.getOwnerId());
        data.put("title", property.getTitle());
        data.put("status", property.getStatus().name());
        publish("property." + action, data, List.of(property.getOwnerId()),
                moderation ? MODERATION : List.of(), catalogueChanged);
    }

    /** review.created: the host and the guest who wrote it; the rating changed for everyone. */
    public void reviewPosted(com.micro_service.property.entity.Property property, UUID guestId, int rating) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("propertyId", property.getId());
        data.put("ownerId", property.getOwnerId());
        data.put("guestId", guestId);
        data.put("title", property.getTitle());
        data.put("rating", rating);
        publish("review.created", data, List.of(property.getOwnerId(), guestId), List.of(), true);
    }

    void publish(String event, Map<String, Object> data, List<UUID> userIds, List<String> roles, boolean everyone) {
        Runnable send = () -> executor.execute(() -> {
            try {
                Map<String, Object> body = new LinkedHashMap<>();
                body.put("event", event);
                body.put("data", data);
                body.put("userIds", userIds.stream().filter(Objects::nonNull).distinct().toList());
                body.put("roles", roles);
                body.put("everyone", everyone);
                client.post().uri("/internal/events")
                        .header("X-Service-Secret", secret)
                        .body(body)
                        .retrieve()
                        .toBodilessEntity();
            } catch (Exception ex) {
                log.warn("live_event_failed event={} reason={}", event, ex.getMessage());
            }
        });
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    send.run();
                }
            });
        } else {
            send.run();
        }
    }

    @PreDestroy
    void shutdown() {
        executor.shutdown();
    }
}
