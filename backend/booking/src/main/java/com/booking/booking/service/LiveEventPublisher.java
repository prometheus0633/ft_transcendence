package com.booking.booking.service;

import java.time.Duration;
import java.util.ArrayList;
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
 * Pushes booking changes to the real-time gateway (chat service), which
 * forwards them over WebSocket to the guest, the host and admins. Events are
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

    public LiveEventPublisher(RestClient.Builder builder,
                              @Value("${live-events.base-url}") String baseUrl,
                              @Value("${live-events.secret}") String secret) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(1));
        factory.setReadTimeout(Duration.ofSeconds(2));
        this.client = builder.baseUrl(baseUrl).requestFactory(factory).build();
        this.secret = secret;
    }

    /** booking.created / accepted / declined / cancelled, to guest, host and admins. */
    public void bookingChanged(String action, UUID bookingId, UUID propertyId, UUID guestId, UUID hostId, String status,
                               java.time.LocalDate checkIn, java.time.LocalDate checkOut) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("bookingId", bookingId);
        data.put("propertyId", propertyId);
        data.put("status", status);
        data.put("guestId", guestId);
        data.put("hostId", hostId);
        data.put("checkIn", String.valueOf(checkIn));
        data.put("checkOut", String.valueOf(checkOut));
        List<UUID> users = new ArrayList<>();
        if (guestId != null) users.add(guestId);
        if (hostId != null) users.add(hostId);
        publish("booking." + action, data, users, List.of("ADMIN"), false);
        // Dates were taken or freed: every open page of this stay refreshes its
        // calendar. Public event, so it carries the listing id only.
        if (!"accepted".equals(action)) {
            publish("availability.changed", Map.of("propertyId", propertyId), List.of(), List.of(), true);
        }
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
