package com.college.learning.security;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

@Component
public class CurrentTeacher {
    public long id() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (!(auth instanceof JwtAuthenticationToken jwt) || !auth.isAuthenticated()
                || auth.getAuthorities().stream().noneMatch(a -> a.getAuthority().equals("ROLE_TEACHER")))
            throw new AccessDeniedException("Access denied");
        try { return Long.parseLong(jwt.getToken().getSubject()); }
        catch (RuntimeException invalid) { throw new AccessDeniedException("Access denied"); }
    }
}
