package com.college.learning;

import com.college.learning.dto.CurriculumDtos.*;
import com.college.learning.service.*;
import com.fasterxml.jackson.databind.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest @AutoConfigureMockMvc @TestInstance(TestInstance.Lifecycle.PER_CLASS)
class CurriculumApiIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired BatchService batchService;
    @Autowired SemesterService semesterService;
    @Autowired SubjectService subjectService;
    @Autowired SubjectClassService classService;
    @Autowired PlatformTransactionManager transactions;
    @Autowired JwtDecoder decoder;
    @Autowired org.springframework.security.oauth2.jwt.JwtEncoder encoder;
    @Autowired com.college.learning.config.AuthProperties authProperties;
    JdbcTemplate admin;
    Long teacher, otherTeacher;
    String token, otherToken;
    Map<String,Long> owned, foreign;

    @BeforeAll void teachers() throws Exception {
        admin=new JdbcTemplate(new DriverManagerDataSource(System.getenv("DB_URL"),System.getenv("DB_MIGRATION_USERNAME"),System.getenv("DB_MIGRATION_PASSWORD")));
        String prefix="crud-"+UUID.randomUUID();
        String hash=new BCryptPasswordEncoder(12).encode("test-password-42!");
        teacher=teacher(prefix,hash);otherTeacher=teacher(prefix+"-other",hash);
        token=login(prefix);otherToken=login(prefix+"-other");
    }
    Long teacher(String code,String hash) {
        return admin.queryForObject("insert into learning.teachers(teacher_code,teacher_name,email,password_hash) values (?,'CRUD Test',?,?) returning teacher_id",Long.class,code,code+"@example.invalid",hash);
    }
    String login(String code) throws Exception {
        return mapper.readTree(mvc.perform(post("/api/auth/teacher/login").with(req->{req.setRemoteAddr(UUID.randomUUID().toString());return req;})
                .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(Map.of("teacherId",code,"password","test-password-42!"))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("accessToken").asText();
    }
    @BeforeEach void curriculum() throws Exception { owned=createTree(token,"Owned");foreign=createTree(otherToken,"Foreign"); }
    @AfterEach void cleanRows() {
        SecurityContextHolder.clearContext();
        admin.update("delete from learning.batches where teacher_id in (?,?)",teacher,otherTeacher);
    }
    @AfterAll void cleanTeachers() { admin.update("delete from learning.teachers where teacher_id in (?,?)",teacher,otherTeacher); }

    ResultActions send(MockHttpServletRequestBuilder request,String jwt,Object body) throws Exception {
        if(jwt!=null) request.header("Authorization","Bearer "+jwt);
        if(body!=null) request.contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(body));
        return mvc.perform(request);
    }
    Long create(String url,Object body,String jwt) throws Exception {
        var response=send(post(url),jwt,body).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        var json=mapper.readTree(response);
        assertThat(json.get("id").isTextual()).isTrue();
        assertThat(json.get("createdAt").asText()).endsWith("Z");
        assertThat(response).doesNotContain("password","teacherId","hibernateLazyInitializer","email");
        return Long.valueOf(json.get("id").asText());
    }
    Map<String,Long> createTree(String jwt,String name) throws Exception {
        Map<String,Long> ids=new LinkedHashMap<>();
        ids.put("batches",create("/api/batches",Map.of("batchName",name),jwt));
        ids.put("semesters",create("/api/batches/"+ids.get("batches")+"/semesters",Map.of("semesterNumber",1),jwt));
        ids.put("subjects",create("/api/subjects",Map.of("subjectName","Programming","subjectCode","CS101","semesterId",ids.get("semesters")),jwt));
        ids.put("classes",create("/api/classes",Map.of("className","Foundations","subjectId",ids.get("subjects")),jwt));
        return ids;
    }
    Object payload(String type) {
        return switch(type) {
            case "batches" -> Map.of("batchName","Updated");
            case "semesters" -> Map.of("semesterNumber",2);
            case "subjects" -> Map.of("subjectName","Updated","subjectCode","CS102");
            default -> Map.of("className","Updated");
        };
    }
    List<String> rows() {
        List<String> result=new ArrayList<>();
        for(String table:List.of("batches","batch_semesters","subjects","subject_classes","topics","topic_dependencies"))
            result.addAll(admin.queryForList("select row_to_json(t)::text from learning."+table+" t order by 1",String.class));
        return result;
    }
    void authenticate(String jwt) {
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(decoder.decode(jwt),List.of(new SimpleGrantedAuthority("ROLE_TEACHER"))));
    }

    @Test void completeRealCrudRoundTripAndReadOnlyPublicLists() throws Exception {
        for(String type:owned.keySet()) send(put("/api/"+type+"/"+owned.get(type)),token,payload(type)).andExpect(status().isOk());
        assertThat(admin.queryForObject("select batch_name from learning.batches where batch_id=?",String.class,owned.get("batches"))).isEqualTo("Updated");
        assertThat(admin.queryForObject("select semester_number from learning.batch_semesters where semester_id=?",Integer.class,owned.get("semesters"))).isEqualTo(2);
        assertThat(admin.queryForObject("select subject_code from learning.subjects where subject_id=?",String.class,owned.get("subjects"))).isEqualTo("CS102");
        assertThat(admin.queryForObject("select class_name from learning.subject_classes where class_id=?",String.class,owned.get("classes"))).isEqualTo("Updated");
        var before=rows();
        for(String url:List.of("/api/batches","/api/batches/"+owned.get("batches")+"/semesters","/api/semesters/"+owned.get("semesters")+"/subjects","/api/subjects/"+owned.get("subjects")+"/classes"))
            send(get(url),null,null).andExpect(status().isOk()).andExpect(jsonPath("$.items").isArray());
        assertThat(rows()).isEqualTo(before);
        for(String type:List.of("classes","subjects","semesters","batches")) send(delete("/api/"+type+"/"+owned.get(type)),token,null).andExpect(status().isNoContent());
        assertThat(admin.queryForObject("select count(*) from learning.batches where batch_id=?",Integer.class,foreign.get("batches"))).isEqualTo(1);
    }
    @Test void foreignUpdatesDeletesAndParentCreatesLeaveDatabaseUnchanged() throws Exception {
        var before=rows();
        for(String type:foreign.keySet()) {
            send(put("/api/"+type+"/"+foreign.get(type)),token,payload(type)).andExpect(status().isForbidden());
            send(delete("/api/"+type+"/"+foreign.get(type)),token,null).andExpect(status().isForbidden());
        }
        send(post("/api/batches/"+foreign.get("batches")+"/semesters"),token,Map.of("semesterNumber",2)).andExpect(status().isForbidden());
        send(post("/api/subjects"),token,Map.of("subjectName","Denied","subjectCode","D","semesterId",foreign.get("semesters"))).andExpect(status().isForbidden());
        send(post("/api/classes"),token,Map.of("className","Denied","subjectId",foreign.get("subjects"))).andExpect(status().isForbidden());
        assertThat(rows()).isEqualTo(before);
    }
    @Test void anonymousWritesAndNarrowMethodsAreBlocked() throws Exception {
        var before=rows();
        send(post("/api/batches"),null,Map.of("batchName","No")).andExpect(status().isUnauthorized());
        send(post("/api/batches/"+owned.get("batches")+"/semesters"),null,Map.of("semesterNumber",2)).andExpect(status().isUnauthorized());
        send(post("/api/subjects"),null,Map.of("subjectName","No","subjectCode","N","semesterId",owned.get("semesters"))).andExpect(status().isUnauthorized());
        send(post("/api/classes"),null,Map.of("className","No","subjectId",owned.get("subjects"))).andExpect(status().isUnauthorized());
        for(String type:owned.keySet()) {
            send(put("/api/"+type+"/"+owned.get(type)),null,payload(type)).andExpect(status().isUnauthorized());
            send(delete("/api/"+type+"/"+owned.get(type)),null,null).andExpect(status().isUnauthorized());
        }
        send(post("/api/teacher/batches"),token,Map.of("batchName","No")).andExpect(status().isForbidden());
        send(patch("/api/batches/"+owned.get("batches")),token,Map.of("batchName","No")).andExpect(status().isForbidden());
        assertThat(rows()).isEqualTo(before);
    }
    @Test void strictJsonRejectsOwnerParentAndAuditInjectionAndCoercion() throws Exception {
        var before=rows();
        for(Object body:List.of(Map.of("batchName","No","teacherId",otherTeacher),Map.of("batchName","No","createdAt","2020-01-01"),Map.of("batchName",123),Map.of("batchName"," "),Map.of("batchName","x".repeat(121)),Map.of()))
            send(post("/api/batches"),token,body).andExpect(status().isBadRequest());
        for(Object number:List.of(0,32768,1.5,"2")) send(post("/api/batches/"+owned.get("batches")+"/semesters"),token,Map.of("semesterNumber",number)).andExpect(status().isBadRequest());
        send(put("/api/subjects/"+owned.get("subjects")),token,Map.of("subjectName","No","subjectCode","N","semesterId",foreign.get("semesters"))).andExpect(status().isBadRequest());
        send(put("/api/classes/"+owned.get("classes")),token,Map.of("className","No","subjectId",foreign.get("subjects"))).andExpect(status().isBadRequest());
        send(post("/api/subjects"),token,Map.of("subjectName","No","subjectCode","N","semesterId",-1)).andExpect(status().isBadRequest());
        send(post("/api/classes"),token,Map.of("className","x".repeat(161),"subjectId",owned.get("subjects"))).andExpect(status().isBadRequest());
        assertThat(rows()).isEqualTo(before);
    }
    @Test void normalizedDuplicatesConflictAndFailedUpdatesRollBack() throws Exception {
        var before=rows();
        List<Object[]> requests=List.of(
            new Object[]{"/api/batches",Map.of("batchName"," owned ")},
            new Object[]{"/api/batches/"+owned.get("batches")+"/semesters",Map.of("semesterNumber",1)},
            new Object[]{"/api/subjects",Map.of("subjectName","Different","subjectCode"," cs101 ","semesterId",owned.get("semesters"))},
            new Object[]{"/api/classes",Map.of("className"," foundations ","subjectId",owned.get("subjects"))});
        for(var request:requests) send(post((String)request[0]),token,request[1]).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
        assertThat(rows()).isEqualTo(before);
        Long sibling=create("/api/subjects",Map.of("subjectName","Other","subjectCode","CS2","semesterId",owned.get("semesters")),token);
        before=rows();
        send(put("/api/subjects/"+sibling),token,Map.of("subjectName","Should roll back","subjectCode","cs101")).andExpect(status().isConflict());
        assertThat(rows()).isEqualTo(before);
        // The same batch name is legal under a different teacher.
        create("/api/batches",Map.of("batchName","Owned"),otherToken);
    }
    @Test void boundedPaginationAndTeacherScopeAreStable() throws Exception {
        create("/api/batches",Map.of("batchName","AAA"),token);
        create("/api/batches",Map.of("batchName","ZZZ"),token);
        var first=send(get("/api/teacher/batches?page=0&size=1"),token,null).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(3)).andExpect(jsonPath("$.totalPages").value(3))
                .andExpect(jsonPath("$.items[0].batchName").value("AAA")).andReturn().getResponse().getContentAsString();
        var second=send(get("/api/teacher/batches?page=1&size=1"),token,null).andExpect(status().isOk()).andExpect(jsonPath("$.items[0].batchName").value("Owned")).andReturn().getResponse().getContentAsString();
        assertThat(first).doesNotContain("Foreign"); assertThat(second).doesNotContain("Foreign");
        for(String query:List.of("page=-1","size=0","size=101","page=abc","page=2147483647&size=100"))
            send(get("/api/batches?"+query),null,null).andExpect(status().isBadRequest());
        send(get("/api/teacher/batches?page=8&size=20"),token,null).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
    }
    @Test void missingParentsDifferFromEmptyListsAndOwnershipErrorsAreUniform() throws Exception {
        Long empty=create("/api/batches",Map.of("batchName","Empty"),token);
        send(get("/api/batches/"+empty+"/semesters"),null,null).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        for(String url:List.of("/api/batches/9223372036854775807/semesters","/api/semesters/9223372036854775807/subjects","/api/subjects/9223372036854775807/classes"))
            send(get(url),null,null).andExpect(status().isNotFound());
        for(String id:List.of("0","-1","invalid","9223372036854775808")) send(put("/api/batches/"+id),token,Map.of("batchName","No")).andExpect(status().isBadRequest());
        var missing=send(delete("/api/batches/9223372036854775807"),token,null).andExpect(status().isForbidden()).andReturn().getResponse().getContentAsString();
        var denied=send(delete("/api/batches/"+foreign.get("batches")),token,null).andExpect(status().isForbidden()).andReturn().getResponse().getContentAsString();
        assertThat(missing).isEqualTo(denied);
    }
    @Test void servicesEnforceAuthenticationAndOwnershipWithoutHttp() {
        var before=rows();
        assertThatThrownBy(()->batchService.create(new BatchWrite("No"))).isInstanceOf(org.springframework.security.core.AuthenticationException.class);
        assertThatThrownBy(()->semesterService.create(owned.get("batches"),new SemesterWrite(2))).isInstanceOf(org.springframework.security.core.AuthenticationException.class);
        assertThatThrownBy(()->subjectService.create(new SubjectCreate("No","N",owned.get("semesters")))).isInstanceOf(org.springframework.security.core.AuthenticationException.class);
        assertThatThrownBy(()->classService.create(new ClassCreate("No",owned.get("subjects")))).isInstanceOf(org.springframework.security.core.AuthenticationException.class);
        authenticate(token);
        assertThatThrownBy(()->batchService.update(foreign.get("batches"),new BatchWrite("No"))).isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        assertThatThrownBy(()->semesterService.create(foreign.get("batches"),new SemesterWrite(2))).isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        assertThatThrownBy(()->subjectService.create(new SubjectCreate("No","N",foreign.get("semesters")))).isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        assertThatThrownBy(()->classService.create(new ClassCreate("No",foreign.get("subjects")))).isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        assertThat(rows()).isEqualTo(before);
    }
    @Test void joinedServiceTransactionRollsBackEarlierSuccessfulStep() {
        authenticate(token);var before=rows();
        var transaction=new TransactionTemplate(transactions);
        assertThatThrownBy(()->transaction.executeWithoutResult(status->{
            batchService.create(new BatchWrite("Must roll back"));
            semesterService.create(foreign.get("batches"),new SemesterWrite(2));
        })).isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        assertThat(rows()).isEqualTo(before);
    }
    @Test void concurrentDuplicateCreatesHaveOneWinner() throws Exception {
        var start=new CountDownLatch(1);var pool=Executors.newFixedThreadPool(2);
        try {
            Callable<Integer> create=()->{start.await();return send(post("/api/batches"),token,Map.of("batchName","Concurrent")).andReturn().getResponse().getStatus();};
            var a=pool.submit(create);var b=pool.submit(create);start.countDown();
            assertThat(List.of(a.get(20,TimeUnit.SECONDS),b.get(20,TimeUnit.SECONDS))).containsExactlyInAnyOrder(201,409);
            assertThat(admin.queryForObject("select count(*) from learning.batches where teacher_id=? and batch_name='Concurrent'",Integer.class,teacher)).isEqualTo(1);
        } finally { pool.shutdownNow(); }
    }
    @Test void batchDeletionCascadesThroughTopicsWithoutTouchingOtherTeacher() throws Exception {
        Long topic=admin.queryForObject("insert into learning.topics(topic_name,class_id) values ('Fixture topic',?) returning topic_id",Long.class,owned.get("classes"));
        Long dependent=admin.queryForObject("insert into learning.topics(topic_name,class_id) values ('Dependent',?) returning topic_id",Long.class,owned.get("classes"));
        var tx=new TransactionTemplate(new org.springframework.jdbc.datasource.DataSourceTransactionManager(admin.getDataSource()));
        tx.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_SERIALIZABLE);
        tx.executeWithoutResult(s->admin.update("insert into learning.topic_dependencies(topic_id,prerequisite_topic_id) values (?,?)",dependent,topic));
        send(delete("/api/batches/"+owned.get("batches")),token,null).andExpect(status().isNoContent());
        assertThat(admin.queryForObject("select count(*) from learning.topics where topic_id in (?,?)",Integer.class,topic,dependent)).isZero();
        assertThat(admin.queryForObject("select count(*) from learning.topic_dependencies where topic_id=?",Integer.class,dependent)).isZero();
        assertThat(admin.queryForObject("select count(*) from learning.subject_classes where class_id=?",Integer.class,foreign.get("classes"))).isEqualTo(1);
        assertThat(admin.queryForObject("select count(*) from learning.teachers where teacher_id=?",Integer.class,teacher)).isEqualTo(1);
    }

    @Test void expiredAndTamperedTokensCannotWriteRealData() throws Exception {
        var now=java.time.Instant.now();
        var claims=org.springframework.security.oauth2.jwt.JwtClaimsSet.builder()
                .issuer(authProperties.issuer()).audience(List.of(authProperties.audience())).subject(teacher.toString())
                .issuedAt(now.minusSeconds(600)).expiresAt(now.minusSeconds(300)).claim("role","TEACHER").build();
        String expired=encoder.encode(org.springframework.security.oauth2.jwt.JwtEncoderParameters.from(
                org.springframework.security.oauth2.jwt.JwsHeader.with(org.springframework.security.oauth2.jose.jws.MacAlgorithm.HS256).build(),claims)).getTokenValue();
        var before=rows();
        for(String bad:List.of(expired,"invalid-token")) {
            send(post("/api/batches"),bad,Map.of("batchName","No")).andExpect(status().isUnauthorized());
            send(put("/api/subjects/"+owned.get("subjects")),bad,payload("subjects")).andExpect(status().isUnauthorized());
            send(delete("/api/classes/"+owned.get("classes")),bad,null).andExpect(status().isUnauthorized());
        }
        assertThat(rows()).isEqualTo(before);
    }
    @Test void intermediateCascadesPreserveAncestorsAndExternalDependentTopics() throws Exception {
        Long sibling=create("/api/classes",Map.of("className","Keep class","subjectId",owned.get("subjects")),token);
        Long prerequisite=admin.queryForObject("insert into learning.topics(topic_name,class_id) values ('Prerequisite',?) returning topic_id",Long.class,owned.get("classes"));
        Long dependent=admin.queryForObject("insert into learning.topics(topic_name,class_id) values ('Surviving dependent',?) returning topic_id",Long.class,sibling);
        var tx=new TransactionTemplate(new org.springframework.jdbc.datasource.DataSourceTransactionManager(admin.getDataSource()));
        tx.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_SERIALIZABLE);
        tx.executeWithoutResult(s->admin.update("insert into learning.topic_dependencies(topic_id,prerequisite_topic_id) values (?,?)",dependent,prerequisite));
        send(delete("/api/classes/"+owned.get("classes")),token,null).andExpect(status().isNoContent());
        assertThat(admin.queryForObject("select count(*) from learning.topics where topic_id=?",Integer.class,dependent)).isEqualTo(1);
        assertThat(admin.queryForObject("select count(*) from learning.topic_dependencies where topic_id=?",Integer.class,dependent)).isZero();
        assertThat(admin.queryForObject("select count(*) from learning.subjects where subject_id=?",Integer.class,owned.get("subjects"))).isEqualTo(1);
        send(delete("/api/subjects/"+owned.get("subjects")),token,null).andExpect(status().isNoContent());
        assertThat(admin.queryForObject("select count(*) from learning.topics where topic_id=?",Integer.class,dependent)).isZero();
        assertThat(admin.queryForObject("select count(*) from learning.batch_semesters where semester_id=?",Integer.class,owned.get("semesters"))).isEqualTo(1);
        var more=createTree(token,"Semester cascade");
        send(delete("/api/semesters/"+more.get("semesters")),token,null).andExpect(status().isNoContent());
        assertThat(admin.queryForObject("select count(*) from learning.subject_classes where class_id=?",Integer.class,more.get("classes"))).isZero();
        assertThat(admin.queryForObject("select count(*) from learning.batches where batch_id=?",Integer.class,more.get("batches"))).isEqualTo(1);
        assertThat(admin.queryForObject("select count(*) from learning.subject_classes where class_id=?",Integer.class,foreign.get("classes"))).isEqualTo(1);
    }
}
