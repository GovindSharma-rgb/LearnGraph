package com.college.learning.dto;

public record LoginResponse(String accessToken, String tokenType, long expiresIn) {
    @Override public String toString() { return "LoginResponse[REDACTED]"; }
}
