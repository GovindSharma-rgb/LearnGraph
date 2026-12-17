package com.college.learning.config;

import jakarta.validation.constraints.*;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties("app.auth")
public record AuthProperties(@NotBlank String secret, @NotBlank String issuer,
        @NotBlank String audience, @Min(60) @Max(3600) long ttlSeconds,
        @NotEmpty List<@NotBlank String> allowedOrigins) {
    @Override public String toString() { return "AuthProperties[REDACTED]"; }
}
