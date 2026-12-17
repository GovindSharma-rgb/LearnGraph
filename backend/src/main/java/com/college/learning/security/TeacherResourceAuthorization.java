package com.college.learning.security;

import java.util.function.Supplier;
import java.util.regex.Pattern;
import org.springframework.security.authorization.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import org.springframework.stereotype.Component;

@Component
public class TeacherResourceAuthorization implements AuthorizationManager<RequestAuthorizationContext> {
    private static final Pattern RESOURCE = Pattern.compile("/api/(?:teacher/)?(batches|semesters|subjects|classes|topics|dependencies)/([0-9]+)(?:/.*)?");
    private final Ownership ownership;
    public TeacherResourceAuthorization(Ownership ownership) { this.ownership = ownership; }
    @Override public AuthorizationDecision check(Supplier<Authentication> authentication, RequestAuthorizationContext context) {
        var request = context.getRequest();
        var match = RESOURCE.matcher(request.getRequestURI().substring(request.getContextPath().length()));
        if (!match.matches()) return new AuthorizationDecision(false);
        try {
            return new AuthorizationDecision(ownership.owns(authentication.get(), match.group(1), Long.valueOf(match.group(2))));
        } catch (NumberFormatException invalid) { return new AuthorizationDecision(false); }
    }
}
