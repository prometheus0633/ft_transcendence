package com.booking.auth.gdpr;

import com.booking.auth.security.AuthenticatedUser;
import java.time.LocalDate;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class GdprController {
    private static final long EXPORT_GAP_MS = 10_000;
    private static final long DELETION_REQUEST_GAP_MS = 60_000;

    private final GdprService gdpr;
    private final Map<String, Long> lastCall = new ConcurrentHashMap<>();

    public GdprController(GdprService gdpr) {
        this.gdpr = gdpr;
    }

    public record ConfirmDeletion(String token) {}

    @GetMapping("/api/users/me/export")
    public ResponseEntity<Map<String, Object>> export(@AuthenticationPrincipal AuthenticatedUser principal) {
        throttle("export:" + principal.id(), EXPORT_GAP_MS);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"rentright-data-" + LocalDate.now() + ".json\"")
                .body(gdpr.export(principal.id()));
    }

    @PostMapping("/api/users/me/deletion-request")
    public ResponseEntity<GdprService.DeletionRequested> requestDeletion(
            @AuthenticationPrincipal AuthenticatedUser principal) {
        throttle("delete:" + principal.id(), DELETION_REQUEST_GAP_MS);
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(gdpr.requestDeletion(principal.id()));
    }

    @PostMapping("/api/auth/account-deletion/confirm")
    public Map<String, Object> confirmDeletion(@RequestBody ConfirmDeletion request) {
        gdpr.confirmDeletion(request == null ? null : request.token());
        return Map.of("deleted", true);
    }

    private void throttle(String key, long gapMs) {
        long now = System.currentTimeMillis();
        Long previous = lastCall.put(key, now);
        if (previous != null && now - previous < gapMs) {
            lastCall.put(key, previous);
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Please wait a moment before trying again.");
        }
    }

}
