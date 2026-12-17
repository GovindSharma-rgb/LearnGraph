package com.college.learning.security;

import com.github.benmanes.caffeine.cache.*;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

/** Bounded per-process, per-peer limit; never trusts client-supplied forwarding headers. */
@Component
public class LoginRateLimiter {
    private final Cache<String, AtomicInteger> attempts = Caffeine.newBuilder()
            .maximumSize(10000).expireAfterWrite(Duration.ofMinutes(1)).build();
    public void check(String peer) {
        if (attempts.get(peer, key -> new AtomicInteger()).incrementAndGet() > 20)
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Try again later");
    }
}
