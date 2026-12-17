# Phase 5: Teacher authentication and security

Phase 5 completed locally on 2026-11-04. Phase 6 has since added curriculum CRUD; see
phase-6-curriculum-api.md for current endpoint availability and the 38-test regression result. All entities,
tables and V1/V2 migrations are unchanged. No Supabase connection is required.

## Implementation

- config/SecurityConfig.java: stateless Spring Security filter chain, BCrypt encoder, HS256 JWT
  encoder/decoder, strict claim validation, CORS, safe 401/403 responses and method security.
- config/AuthProperties.java: validated environment-backed signing/configuration settings.
- controller/TeacherAuthController.java and service/TeacherAuthenticationService.java: teacher login
  and authenticated identity inspection, with explicit response DTOs.
- dto/LoginRequest.java and LoginResponse.java: constrained input and minimal token output, with
  redacted toString methods to prevent incidental logging of passwords or tokens.
- security/Ownership.java and TeacherResourceAuthorization.java: ownership checks through the
  existing repositories, deriving the owner exclusively from the authenticated JWT subject.
- security/LoginRateLimiter.java: bounded per-peer login attempt limits.
- exception/AuthenticationErrors.java: uniform credential errors and safe validation/rate-limit responses.

Paths above are relative to backend/src/main/java/com/college/learning.

## Local configuration

Add these variables to the root .env for Compose, or backend/.env for host Maven:

```dotenv
JWT_SECRET=<output-of-openssl-rand-base64-32>
JWT_ISSUER=college-learning-local
JWT_AUDIENCE=college-learning-api
JWT_TTL_SECONDS=900
CORS_ALLOWED_ORIGINS=http://localhost:5173
```

Generate the secret locally with `openssl rand -base64 32`. Never commit it or use a VITE_ variable.
The secret has no default and must decode to at least 32 bytes. Token lifetime must be 60–3600 seconds.
Issuer, audience and CORS defaults support local development and can be overridden. A comma-separated
CORS origin list is supported; wildcard origins are rejected. CORS allows Authorization/Content-Type
headers and does not allow browser credentials/cookies. Restart the backend after configuration changes.
Compose passes these settings to both the backend and verification service.

## Login API

POST /api/auth/teacher/login with Content-Type: application/json:

```json
{"teacherId":"YOUR_TEACHER_CODE","password":"your-password"}
```

Teacher ID here means the existing teacher_code, normalized with trim/case-insensitive lookup.
Passwords are neither trimmed nor normalized. BCrypt matching uses cost-12 hashes for newly generated
passwords; passwords longer than 72 UTF-8 bytes are rejected rather than silently truncated.
Missing teacher codes still execute a dummy BCrypt match to reduce username-enumeration timing differences.
Wrong IDs and wrong passwords receive the identical 401 response:

```json
{"code":"INVALID_CREDENTIALS","message":"Invalid teacher ID or password"}
```

A successful response is `{ "accessToken": "<signed JWT>", "tokenType": "Bearer", "expiresIn": 900 }`.
Responses prohibit caching. Send `Authorization: Bearer <accessToken>` for authenticated requests.
GET /api/auth/teacher/me returns the signed numeric teacher ID as a string and the TEACHER role.
The login request uses the teacher code; the JWT subject and /me teacherId use the database primary key.
No password, password hash, email or teacher entity is included in authentication responses/tokens.
Malformed JSON or invalid fields return 400 without echoing rejected values.

Teacher accounts must be provisioned administratively using BCrypt hashes, for example produced by
Spring Security's configured `PasswordEncoder.encode` (BCrypt strength 12), and inserted through the
migration/administrative database identity. The runtime role deliberately cannot insert/update teachers.
There is no public registration endpoint and no seeded default teacher or password. Test accounts are
created with BCrypt and removed automatically; they are not available for normal login after tests.

## JWT authentication and endpoint policy

Spring Security's BearerTokenAuthenticationFilter performs authentication through NimbusJwtDecoder;
no custom cryptographic parser or duplicate token filter is introduced. Only HS256 signatures from
the configured key are accepted. Validation checks issuer, audience, role, positive numeric subject,
issued-at and expiration. Expiration uses zero clock skew, so hosts must have synchronized clocks.
Missing expiry/issued-at, future issued-at, invalid signatures and malformed claims are rejected.
The teacher must still exist in the database for a token to authenticate.

There is no HTTP session, form login, Basic authentication or authentication cookie. CSRF is disabled
for this header-token API. Tokens are not accepted from query parameters. Only health is publicly
exposed through Actuator; the previous /actuator/env check now correctly expects 401 because security
blocks it before routing. Unknown endpoints are denied by default.

Public GET routes are explicitly limited to the planned curriculum paths: batches, a batch's semesters,
a semester's subjects, a subject's classes, a class's topics, topic details, dependencies and graph.
Student public access does not require a token. An invalid token that is explicitly supplied is rejected
even on a public route. Teacher management routes never inherit the public GET exception.

Management resource paths require a valid teacher token and ownership of the identified batch, semester,
subject, class, topic or dependency. Both missing and foreign management resources return 403, avoiding
an existence distinction. Anonymous management requests return 401. /api/teacher/batches is restricted
to authenticated teachers; its future list implementation must query using the signed teacher ID.

Collection creation endpoints without a resource ID (such as POST /api/subjects and POST /api/batches)
were denied in Phase 5. Phase 6 now enables explicit teacher-only methods and verifies parents through
ownership-scoped database queries inside its transactional services. Future endpoints must also enforce `@PreAuthorize("@ownership.owns(authentication, 'semesters', #semesterId)")`
or equivalent checks on parent IDs from DTOs before writes. Use the appropriate resource name for other
parents. Updates must never accept a replacement owner/parent; immutable schema ancestry supports this.
Keep mutation ownership checks and writes inside service transactions; use existing ownership-scoped
repository operations. Do not rely solely on frontend guards or a client-supplied teacher ID.

## Operational behavior

Login attempts are limited to 20 per minute per direct peer address. The cache is bounded to 10,000
peers, local to one process and resets on restart. It ignores spoofable forwarding headers. Multi-instance
or reverse-proxy deployment requires trusted proxy configuration and coordinated upstream throttling at
the deployment stage; this local limit is not a distributed brute-force defense.

Expired/invalid tokens yield a generic 401 plus WWW-Authenticate: Bearer. The client should discard the
token and log in again. There is no refresh token or logout/revocation database in this phase. Password
changes do not invalidate existing tokens before expiry; deleting the teacher prevents further use, and
rotating the signing key invalidates all tokens. Never log credentials/tokens or persist them in source.

## Verification

Run `docker compose --profile verify run --rm verify` after setting the local environment.
Maven verify and executable JAR packaging succeeded on Java 21 and PostgreSQL 17.11:

- 4 existing database connectivity/schema tests passed.
- 10 existing repository/entity tests passed.
- 11 new authentication/security integration tests passed.
- Total: 25 tests; 0 failures, 0 errors, 0 skipped.

New coverage includes successful login and claims, identical wrong-password/unknown-ID errors,
invalid input, missing token, valid-token identity access, expired/wrong-issuer/wrong-audience/wrong-role/
unknown-subject tokens, malformed/tampered tokens, public GET access, CORS preflight, throttling and
owned/foreign read/write authorization for all six curriculum resource types.

Security tests use real BCrypt, real signed tokens and PostgreSQL fixtures through the production
filter chain. Test-only read/write probe controllers exercise public/management route policy without
implementing Phase 6 CRUD. Their successful write response indicates authorization passed, not a real
academic-data mutation; they are absent from the packaged application's main classes. Phase 6 now adds
end-to-end tests of actual CRUD writes and parent IDs from request bodies; overlapping public/PUT probes
were replaced with real controllers. The counts above describe the original Phase 5 milestone.

The verification containers were stopped; volumes and existing work were preserved.
Migration checksums remain unchanged:
- V1: d257289b626ba6d2a0c004c4007fab08e943426031abc20e70f3cac1e6226c1d
- V2: 18d1d46a5c33684e7f6fa5acdbb869aeb2a17dc7b747d6c94b28e459c93bba8f

References:
- https://docs.spring.io/spring-security/reference/6.5/servlet/oauth2/resource-server/jwt.html
- https://docs.spring.io/spring-security/reference/6.5/servlet/authorization/method-security.html
