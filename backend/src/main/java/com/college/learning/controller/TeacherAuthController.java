package com.college.learning.controller;

import com.college.learning.dto.*;
import com.college.learning.security.LoginRateLimiter;
import com.college.learning.service.TeacherAuthenticationService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth/teacher")
public class TeacherAuthController {
    private final TeacherAuthenticationService authentication;
    private final LoginRateLimiter limiter;
    public TeacherAuthController(TeacherAuthenticationService authentication, LoginRateLimiter limiter) {
        this.authentication=authentication; this.limiter=limiter;
    }
    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest body, HttpServletRequest request) {
        limiter.check(request.getRemoteAddr());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(authentication.login(body));
    }
    @GetMapping("/me")
    public Map<String,String> me(@AuthenticationPrincipal Jwt jwt) {
        return Map.of("teacherId", jwt.getSubject(), "role", "TEACHER");
    }
}
