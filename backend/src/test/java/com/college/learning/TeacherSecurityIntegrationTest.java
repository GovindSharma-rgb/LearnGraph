package com.college.learning;

import com.college.learning.config.AuthProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.*;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.test.web.servlet.*;
import org.springframework.web.bind.annotation.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TeacherSecurityIntegrationTest.Probes.class)
class TeacherSecurityIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired JwtEncoder encoder;
    @Autowired JwtDecoder decoder;
    @Autowired AuthProperties settings;
    static JdbcTemplate admin;
    static Long teacher, otherTeacher;
    static Map<String, Long> owned, foreign;
    static String code;
    static final String PASSWORD = "local-test-password-27!";

    // Probes exist only in tests: exercise the production filter chain without Phase 6 CRUD.
    @TestConfiguration
    static class Probes {
        @Bean ProbeController probeController() { return new ProbeController(); }
    }
    @RestController
    static class ProbeController {
        @GetMapping("/api/teacher/{type}/{id}") Map<String,String> managementRead() { return Map.of("access", "owned"); }
    }

    @BeforeAll static void fixtures() {
        admin = new JdbcTemplate(new DriverManagerDataSource(System.getenv("DB_URL"),
                System.getenv("DB_MIGRATION_USERNAME"), System.getenv("DB_MIGRATION_PASSWORD")));
        code = "auth-" + UUID.randomUUID();
        String hash = new BCryptPasswordEncoder(12).encode(PASSWORD);
        teacher = teacher(code, hash);
        otherTeacher = teacher(code + "-other", hash);
        owned = curriculum(teacher);
        foreign = curriculum(otherTeacher);
    }
    static Long teacher(String code, String hash) {
        return admin.queryForObject("insert into learning.teachers(teacher_code,teacher_name,email,password_hash) values (?, 'Auth Test', ?, ?) returning teacher_id",
                Long.class, code, code+"@example.invalid", hash);
    }
    static Map<String, Long> curriculum(Long teacher) {
        Map<String,Long> ids = new LinkedHashMap<>();
        ids.put("batches", admin.queryForObject("insert into learning.batches(batch_name,teacher_id) values ('Auth batch',?) returning batch_id",Long.class,teacher));
        ids.put("semesters",admin.queryForObject("insert into learning.batch_semesters(batch_id,semester_number) values (?,1) returning semester_id",Long.class,ids.get("batches")));
        ids.put("subjects",admin.queryForObject("insert into learning.subjects(subject_name,subject_code,semester_id) values ('Subject','CS',?) returning subject_id",Long.class,ids.get("semesters")));
        ids.put("classes",admin.queryForObject("insert into learning.subject_classes(class_name,subject_id) values ('Class',?) returning class_id",Long.class,ids.get("subjects")));
        ids.put("topics",admin.queryForObject("insert into learning.topics(topic_name,class_id) values ('Topic',?) returning topic_id",Long.class,ids.get("classes")));
        Long prerequisite = admin.queryForObject("insert into learning.topics(topic_name,class_id) values ('Prerequisite',?) returning topic_id",Long.class,ids.get("classes"));
        // The unchanged schema requires SERIALIZABLE for dependency insertion.
        var tx = new org.springframework.transaction.support.TransactionTemplate(
                new org.springframework.jdbc.datasource.DataSourceTransactionManager(admin.getDataSource()));
        tx.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_SERIALIZABLE);
        ids.put("dependencies",tx.execute(status -> admin.queryForObject(
                "insert into learning.topic_dependencies(topic_id,prerequisite_topic_id) values (?,?) returning dependency_id",
                Long.class,ids.get("topics"), prerequisite)));
        return ids;
    }
    @AfterAll static void cleanup() {
        if (admin == null) return;
        admin.update("delete from learning.batches where teacher_id in (?,?)", teacher, otherTeacher);
        admin.update("delete from learning.teachers where teacher_id in (?,?)",teacher,otherTeacher);
    }
    ResultActions login(String id, String password) throws Exception {
        return mvc.perform(post("/api/auth/teacher/login").with(request -> {
            request.setRemoteAddr(UUID.randomUUID().toString()); return request;
        }).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(Map.of("teacherId", id,"password",password))));
    }
    String token() throws Exception {
        return mapper.readTree(login(code, PASSWORD).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("accessToken").asText();
    }
    String customToken(Instant issued, Instant expires, String issuer, String audience, String role, String subject) {
        var claims = JwtClaimsSet.builder().issuer(issuer).audience(List.of(audience)).subject(subject)
                .issuedAt(issued).expiresAt(expires).claim("role",role).build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(),claims)).getTokenValue();
    }

    @Test void successfulLoginReturnsSignedTokenWithoutSensitiveFields() throws Exception {
        var response = login("  "+code.toUpperCase()+"  ", PASSWORD).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control","no-store"))
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.expiresIn").value(900))
                .andExpect(jsonPath("$.passwordHash").doesNotExist()).andReturn().getResponse();
        var json = mapper.readTree(response.getContentAsString());
        assertThat(json.size()).isEqualTo(3);
        var jwt = decoder.decode(json.get("accessToken").asText());
        assertThat(jwt.getSubject()).isEqualTo(teacher.toString());
        assertThat(jwt.getClaims()).doesNotContainKeys("password", "passwordHash", "email");
        assertThat(response.getContentAsString()).doesNotContain(PASSWORD, "$2b$", "$2a$");
        assertThat(jwt.getExpiresAt()).isAfter(jwt.getIssuedAt());
    }
    @Test void incorrectPasswordAndUnknownTeacherHaveIdenticalErrors() throws Exception {
        String wrong = login(code,"wrong-password").andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();
        String missing = login("unknown-teacher",PASSWORD).andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();
        assertThat(wrong).isEqualTo(missing).doesNotContain(code,PASSWORD,"hash");
    }
    @Test void malformedRequestsDoNotEchoSecrets() throws Exception {
        login("",PASSWORD).andExpect(status().isBadRequest()).andExpect(jsonPath("$.password").doesNotExist());
        login(code,"x".repeat(73)).andExpect(status().isBadRequest());
        login(code,"é".repeat(40)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/teacher/login").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
    }
    @Test void protectedEndpointsRejectAnonymousMutations() throws Exception {
        mvc.perform(get("/api/auth/teacher/me")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/teacher/batches/"+owned.get("batches"))).andExpect(status().isUnauthorized());
        for (String root : List.of("batches","subjects","classes","topics")) {
            mvc.perform(post("/api/"+root).contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isUnauthorized());
            mvc.perform(put("/api/"+root+"/"+owned.get(root))).andExpect(status().isUnauthorized());
            mvc.perform(delete("/api/"+root+"/"+owned.get(root))).andExpect(status().isUnauthorized());
        }
    }
    @Test void tokenAuthenticatesTeacherWithoutSession() throws Exception {
        mvc.perform(get("/api/auth/teacher/me").header("Authorization","Bearer "+token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.teacherId").value(teacher.toString()))
                .andExpect(header().doesNotExist("Set-Cookie"));
    }
    @Test void publicStudentReadNeedsNoToken() throws Exception {
        mvc.perform(get("/api/batches")).andExpect(status().isOk()).andExpect(jsonPath("$.items").isArray());
    }
    @Test void teachersCanReadAndModifyOnlyOwnedResourcePaths() throws Exception {
        String bearer="Bearer "+token();
        for (String type : owned.keySet()) {
            mvc.perform(get("/api/teacher/"+type+"/"+owned.get(type)).header("Authorization",bearer))
                    .andExpect(status().isOk());
            mvc.perform(get("/api/teacher/"+type+"/"+foreign.get(type)).header("Authorization",bearer))
                    .andExpect(status().isForbidden());
            if (type.equals("dependencies")) {
                mvc.perform(delete("/api/dependencies/"+foreign.get(type)).header("Authorization",bearer)).andExpect(status().isForbidden());
                mvc.perform(delete("/api/dependencies/"+owned.get(type)).header("Authorization",bearer)).andExpect(status().isNoContent());
            } else {
                mvc.perform(put("/api/"+type+"/"+owned.get(type)).header("Authorization",bearer)
                        .contentType(MediaType.APPLICATION_JSON).content(updatePayload(type))).andExpect(status().isOk());
                if (type.equals("topics")) {
                    // PUT replaces the prerequisite set atomically, so edge identities may change.
                    owned.put("dependencies", admin.queryForObject("select dependency_id from learning.topic_dependencies where topic_id=?",Long.class,owned.get("topics")));
                }
                mvc.perform(put("/api/"+type+"/"+foreign.get(type)).header("Authorization",bearer)
                        .contentType(MediaType.APPLICATION_JSON).content(updatePayload(type))).andExpect(status().isForbidden());
            }
        }
        mvc.perform(get("/api/teacher/batches/9223372036854775807").header("Authorization",bearer))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/subjects").header("Authorization",bearer).contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("subjectName","Forbidden","subjectCode","NO","semesterId",foreign.get("semesters"))))).andExpect(status().isForbidden());
    }
    String updatePayload(String type) throws Exception {
        return mapper.writeValueAsString(switch(type) {
            case "batches" -> Map.of("batchName","Updated auth batch");
            case "semesters" -> Map.of("semesterNumber",2);
            case "subjects" -> Map.of("subjectName","Updated subject","subjectCode","CS2");
            case "classes" -> Map.of("className","Updated class");
            case "topics" -> Map.of("topicName","Updated topic","description","Updated","prerequisiteTopicIds",admin.queryForList("select prerequisite_topic_id from learning.topic_dependencies where topic_id=?",Long.class,owned.get("topics")));
            default -> Map.of();
        });
    }
    @Test void expiredWrongIssuerAudienceRoleAndUnknownSubjectAreRejected() throws Exception {
        var now=Instant.now();
        List<String> invalid=List.of(
            customToken(now.minusSeconds(600),now.minusSeconds(300),settings.issuer(),settings.audience(),"TEACHER",teacher.toString()),
            customToken(now,now.plusSeconds(300),"wrong-issuer",settings.audience(),"TEACHER",teacher.toString()),
            customToken(now,now.plusSeconds(300),settings.issuer(),"wrong-audience","TEACHER",teacher.toString()),
            customToken(now,now.plusSeconds(300),settings.issuer(),settings.audience(),"STUDENT",teacher.toString()),
            customToken(now,now.plusSeconds(300),settings.issuer(),settings.audience(),"TEACHER","9223372036854775807"),
            customToken(now,now.plusSeconds(300),settings.issuer(),settings.audience(),"TEACHER","not-a-number"));
        for (String jwt:invalid) mvc.perform(get("/api/auth/teacher/me").header("Authorization","Bearer "+jwt))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }
    @Test void malformedAndTamperedTokensAreRejectedEvenOnPublicRoutes() throws Exception {
        var jwt=token();
        var parts=jwt.split("\\.");
        // Alter the signature's first byte, avoiding ambiguous base64 padding bits.
        String altered=parts[0]+"."+parts[1]+"."+(parts[2].startsWith("A") ? "B" : "A")+parts[2].substring(1);
        for (String bad:List.of("not-a-jwt",altered)) {
            mvc.perform(get("/api/auth/teacher/me").header("Authorization","Bearer "+bad)).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/batches").header("Authorization","Bearer "+bad)).andExpect(status().isUnauthorized());
        }
    }
    @Test void corsAllowsConfiguredFrontendAndRejectsOtherOrigins() throws Exception {
        mvc.perform(options("/api/auth/teacher/login").header("Origin","http://localhost:5173")
                .header("Access-Control-Request-Method","POST").header("Access-Control-Request-Headers","content-type,authorization"))
                .andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Origin","http://localhost:5173"));
        mvc.perform(options("/api/auth/teacher/login").header("Origin","https://untrusted.invalid")
                .header("Access-Control-Request-Method","POST")).andExpect(status().isForbidden());
    }
    @Test void repeatedLoginAttemptsAreLimited() throws Exception {
        for (int i=0;i<21;i++) {
            var result=mvc.perform(post("/api/auth/teacher/login").with(req -> {req.setRemoteAddr("192.0.2.99");return req;})
                    .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(Map.of("teacherId",code,"password","é".repeat(40)))));
            result.andExpect(i<20 ? status().isUnauthorized() : status().isTooManyRequests());
        }
    }
}
