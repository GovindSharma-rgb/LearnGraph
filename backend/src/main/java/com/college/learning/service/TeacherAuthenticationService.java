package com.college.learning.service;

import com.college.learning.config.AuthProperties;
import com.college.learning.dto.*;
import com.college.learning.repository.TeacherRepository;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TeacherAuthenticationService {
    private final TeacherRepository teachers;
    private final PasswordEncoder passwords;
    private final JwtEncoder encoder;
    private final AuthProperties properties;
    private final String dummyHash;
    public TeacherAuthenticationService(TeacherRepository teachers, PasswordEncoder passwords,
            JwtEncoder encoder, AuthProperties properties) {
        this.teachers=teachers; this.passwords=passwords; this.encoder=encoder; this.properties=properties;
        dummyHash = passwords.encode(java.util.UUID.randomUUID().toString());
    }
    @Transactional(readOnly = true)
    public LoginResponse login(LoginRequest request) {
        if (request.password().getBytes(StandardCharsets.UTF_8).length > 72)
            throw new BadCredentialsException("Invalid teacher ID or password");
        var teacher = teachers.findByTeacherCode(request.teacherId().trim());
        boolean matches = passwords.matches(request.password(), teacher.map(t -> t.getPasswordHash()).orElse(dummyHash));
        if (!matches || teacher.isEmpty()) throw new BadCredentialsException("Invalid teacher ID or password");
        var now = Instant.now();
        var claims = JwtClaimsSet.builder().issuer(properties.issuer()).audience(List.of(properties.audience()))
                .subject(teacher.orElseThrow().getId().toString()).issuedAt(now)
                .expiresAt(now.plusSeconds(properties.ttlSeconds())).claim("role", "TEACHER").build();
        String token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
        return new LoginResponse(token, "Bearer", properties.ttlSeconds());
    }
}
