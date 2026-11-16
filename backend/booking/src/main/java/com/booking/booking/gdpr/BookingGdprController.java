package com.booking.booking.gdpr;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** Service-to-service only: not routed by nginx, requires X-Service-Secret. */
@RestController
@RequestMapping("/internal/gdpr/users/{userId}")
public class BookingGdprController {
    private final BookingGdprService gdpr;
    private final InternalSecret secret;

    public BookingGdprController(BookingGdprService gdpr, InternalSecret secret) {
        this.gdpr = gdpr;
        this.secret = secret;
    }

    @GetMapping("/export")
    public Map<String, Object> export(@RequestHeader(value = "X-Service-Secret", required = false) String s,
                                      @PathVariable UUID userId) {
        secret.require(s);
        return gdpr.export(userId);
    }

    @GetMapping("/blockers")
    public Map<String, Object> blockers(@RequestHeader(value = "X-Service-Secret", required = false) String s,
                                        @PathVariable UUID userId) {
        secret.require(s);
        return gdpr.blockers(userId);
    }

    @PostMapping("/erase")
    public Map<String, Object> erase(@RequestHeader(value = "X-Service-Secret", required = false) String s,
                                     @PathVariable UUID userId) {
        secret.require(s);
        return gdpr.erase(userId);
    }
}
