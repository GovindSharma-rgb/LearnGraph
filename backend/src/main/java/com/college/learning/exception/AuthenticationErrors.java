package com.college.learning.exception;

import java.util.Map;
import org.springframework.http.*;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
public class AuthenticationErrors {
    @ExceptionHandler(BadCredentialsException.class)
    ResponseEntity<Map<String,String>> credentials() {
        return error(401, "INVALID_CREDENTIALS", "Invalid teacher ID or password");
    }
    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class})
    ResponseEntity<Map<String,String>> validation() {
        return error(400, "INVALID_REQUEST", "Invalid request fields");
    }
    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<Map<String,String>> status(ResponseStatusException exception) {
        if (exception.getStatusCode().value() == 429)
            return ResponseEntity.status(429).header("Retry-After", "60").cacheControl(CacheControl.noStore())
                    .body(Map.of("code", "RATE_LIMITED", "message", "Try again later"));
        return error(exception.getStatusCode().value(), "REQUEST_FAILED", "Request could not be completed");
    }
    private ResponseEntity<Map<String,String>> error(int status, String code, String message) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(Map.of("code", code, "message", message));
    }
}
