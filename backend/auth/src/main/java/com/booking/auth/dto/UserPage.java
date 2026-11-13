package com.booking.auth.dto;

import java.util.List;
import java.util.Map;

public record UserPage(List<UserResponse> items, long total, int page, int size, int totalPages,
                       Map<String, Long> roleCounts) {
}
