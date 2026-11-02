package com.micro_service.property.controller;

import java.security.Principal;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.micro_service.property.dto.PropertyResponses;
import com.micro_service.property.security.UserIdentity;
import com.micro_service.property.service.PropertyService;

@RestController
@RequestMapping("/users/me/properties")
public class UserPropertyController {
    private final PropertyService service;

    public UserPropertyController(PropertyService service) {
        this.service = service;
    }

    @GetMapping
    public List<PropertyResponses.PropertyView> list(Principal principal,
            @RequestHeader(value = "X-User-Id", required = false) String userId) {
        return service.ownedBy(UserIdentity.resolve(principal, userId)).stream()
                .map(PropertyResponses.PropertyView::from).toList();
    }
}
