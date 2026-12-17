package com.college.learning.config;

import com.college.learning.repository.TeacherRepository;
import com.college.learning.security.TeacherResourceAuthorization;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import jakarta.servlet.DispatcherType;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.*;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.*;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.*;

@Configuration
@EnableMethodSecurity
@EnableConfigurationProperties(AuthProperties.class)
public class SecurityConfig {
    @Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }
    @Bean SecretKey jwtKey(AuthProperties properties) {
        byte[] key;
        try { key = Base64.getDecoder().decode(properties.secret()); }
        catch (IllegalArgumentException invalid) { throw new IllegalStateException("JWT_SECRET must be valid Base64"); }
        if (key.length < 32) throw new IllegalStateException("JWT_SECRET must decode to at least 32 random bytes");
        return new SecretKeySpec(key, "HmacSHA256");
    }
    @Bean JwtEncoder jwtEncoder(SecretKey jwtKey) { return new NimbusJwtEncoder(new ImmutableSecret<>(jwtKey)); }
    @Bean JwtDecoder jwtDecoder(SecretKey jwtKey, AuthProperties properties) {
        var decoder = NimbusJwtDecoder.withSecretKey(jwtKey).macAlgorithm(MacAlgorithm.HS256).build();
        OAuth2TokenValidator<Jwt> claims = token -> {
            try {
                boolean valid = token.getExpiresAt() != null && token.getIssuedAt() != null
                        && token.getExpiresAt().isAfter(token.getIssuedAt())
                        && !token.getIssuedAt().isAfter(java.time.Instant.now())
                        && token.getAudience().contains(properties.audience())
                        && "TEACHER".equals(token.getClaimAsString("role"))
                        && Long.parseLong(token.getSubject()) > 0;
                if (valid) return OAuth2TokenValidatorResult.success();
            } catch (RuntimeException invalid) { /* Reject malformed claim types without leaking details. */ }
            return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token"));
        };
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                new JwtTimestampValidator(Duration.ZERO), new JwtIssuerValidator(properties.issuer()), claims));
        return decoder;
    }
    @Bean CorsConfigurationSource corsConfigurationSource(AuthProperties properties) {
        var cors = new CorsConfiguration();
        if (properties.allowedOrigins().stream().anyMatch(origin -> origin.contains("*")))
            throw new IllegalStateException("CORS origins must be explicit");
        cors.setAllowedOrigins(properties.allowedOrigins());
        cors.setAllowedMethods(List.of("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cors.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        cors.setAllowCredentials(false);
        cors.setMaxAge(3600L);
        var source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", cors);
        return source;
    }
    @Bean SecurityFilterChain securityFilterChain(HttpSecurity http, TeacherRepository teachers,
            TeacherResourceAuthorization resources) throws Exception {
        http.csrf(csrf -> csrf.disable()) // Stateless Authorization header tokens; no authentication cookies.
            .cors(cors -> {})
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .requestCache(cache -> cache.disable())
            .formLogin(form -> form.disable()).httpBasic(basic -> basic.disable()).logout(logout -> logout.disable())
            .authorizeHttpRequests(auth -> auth
                .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                .requestMatchers(HttpMethod.GET, "/actuator/health").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/auth/teacher/login").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/auth/teacher/me", "/api/teacher/batches").hasRole("TEACHER")
                .requestMatchers(HttpMethod.GET, "/api/batches", "/api/batches/*/semesters",
                        "/api/semesters/*/subjects", "/api/subjects/*/classes", "/api/classes/*/topics",
                        "/api/topics/*", "/api/topics/*/dependencies", "/api/topics/*/graph").permitAll()
                // Ownership is rechecked inside every transactional CRUD service, including body parent IDs.
                .requestMatchers(HttpMethod.POST, "/api/batches", "/api/batches/*/semesters", "/api/subjects", "/api/classes").hasRole("TEACHER")
                .requestMatchers(HttpMethod.PUT, "/api/batches/*", "/api/semesters/*", "/api/subjects/*", "/api/classes/*").hasRole("TEACHER")
                .requestMatchers(HttpMethod.DELETE, "/api/batches/*", "/api/semesters/*", "/api/subjects/*", "/api/classes/*").hasRole("TEACHER")
                .requestMatchers(HttpMethod.POST, "/api/topics", "/api/topics/*/dependencies").hasRole("TEACHER")
                .requestMatchers(HttpMethod.PUT, "/api/topics/*").hasRole("TEACHER")
                .requestMatchers(HttpMethod.DELETE, "/api/topics/*", "/api/dependencies/*").hasRole("TEACHER")
                // Management policy checks are distinct from public student reads.
                .requestMatchers(HttpMethod.GET, "/api/teacher/batches/*", "/api/teacher/semesters/*",
                        "/api/teacher/subjects/*", "/api/teacher/classes/*", "/api/teacher/topics/*", "/api/teacher/dependencies/*").access(resources)
                .anyRequest().denyAll())
            .exceptionHandling(errors -> errors
                .authenticationEntryPoint((request,response,error) -> unauthorized(response))
                .accessDeniedHandler((request,response,error) -> {
                    response.setStatus(403); response.setContentType("application/json");
                    response.getWriter().write("{\"code\":\"FORBIDDEN\",\"message\":\"Access denied\"}");
                }))
            .oauth2ResourceServer(oauth -> oauth
                .authenticationEntryPoint((request,response,error) -> unauthorized(response))
                .jwt(jwt -> jwt.jwtAuthenticationConverter(token -> {
                    if (teachers.findById(Long.valueOf(token.getSubject())).isEmpty())
                        throw new OAuth2AuthenticationException(new OAuth2Error("invalid_token"));
                    return new JwtAuthenticationToken(token, List.of(new SimpleGrantedAuthority("ROLE_TEACHER")));
                })));
        return http.build();
    }
    private static void unauthorized(jakarta.servlet.http.HttpServletResponse response) throws java.io.IOException {
        response.setStatus(401); response.setHeader("WWW-Authenticate", "Bearer");
        response.setContentType("application/json");
        response.getWriter().write("{\"code\":\"UNAUTHORIZED\",\"message\":\"Authentication required or token invalid\"}");
    }
}
