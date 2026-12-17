package com.college.learning.dto;

import jakarta.validation.constraints.*;

public record LoginRequest(@NotBlank @Size(max=64) String teacherId,
                           @NotBlank @Size(max=72) String password) {
    @Override public String toString() { return "LoginRequest[REDACTED]"; }
}
