package com.college.learning;

import com.college.learning.dto.TopicDtos.*;
import com.college.learning.service.*;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import static org.assertj.core.api.Assertions.*;

/** Real TCP requests to embedded Tomcat with committed PostgreSQL transactions. No probe controllers. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class TopicHttpIntegrationTest {
    @Autowired TestRestTemplate http;
    @Autowired TopicService service;
    @Autowired SerializableTransactions transactions;
    @Autowired JdbcTemplate runtimeJdbc;
    @Autowired JwtDecoder decoder;
    JdbcTemplate admin;
    Long teacher,otherTeacher;
    String token,otherToken;
    Map<String,Long> tree,other;
    @BeforeAll void setupTeachers() {
        admin=new JdbcTemplate(new DriverManagerDataSource(System.getenv("DB_URL"),System.getenv("DB_MIGRATION_USERNAME"),System.getenv("DB_MIGRATION_PASSWORD")));
        String code="topics-"+UUID.randomUUID();String hash=new BCryptPasswordEncoder(12).encode("Topic-test-password!");
        teacher=teacher(code,hash);otherTeacher=teacher(code+"-other",hash);
        token=login(code);otherToken=login(code+"-other");
    }
    Long teacher(String code,String hash) {
        return admin.queryForObject("insert into learning.teachers(teacher_code,teacher_name,email,password_hash) values (?,'Topic Test',?,?) returning teacher_id",Long.class,code,code+"@example.invalid",hash);
    }
    String login(String code) {
        return expect(call(HttpMethod.POST,"/api/auth/teacher/login",null,Map.of("teacherId",code,"password","Topic-test-password!")),200).get("accessToken").asText();
    }
    @BeforeEach void setup() { tree=tree("Owned",token);other=tree("Foreign",otherToken); }
    @AfterEach void cleanup() { SecurityContextHolder.clearContext();admin.update("delete from learning.batches where teacher_id in (?,?)",teacher,otherTeacher); }
    @AfterAll void cleanupTeachers() { admin.update("delete from learning.teachers where teacher_id in (?,?)",teacher,otherTeacher); }
    ResponseEntity<JsonNode> call(HttpMethod method,String path,String jwt,Object body) {
        var headers=new HttpHeaders();headers.setContentType(MediaType.APPLICATION_JSON);
        if(jwt!=null)headers.setBearerAuth(jwt);
        return http.exchange(path,method,new HttpEntity<>(body,headers),JsonNode.class);
    }
    JsonNode expect(ResponseEntity<JsonNode> response,int status) {
        assertThat(response.getStatusCode().value()).as("HTTP status; response=%s",response.getBody()).isEqualTo(status);
        return response.getBody();
    }
    Long create(String path,Object body,String jwt) { return expect(call(HttpMethod.POST,path,jwt,body),201).get("id").asLong(); }
    Map<String,Long> tree(String name,String jwt) {
        var result=new HashMap<String,Long>();
        result.put("batch",create("/api/batches",Map.of("batchName",name),jwt));
        result.put("semester",create("/api/batches/"+result.get("batch")+"/semesters",Map.of("semesterNumber",1),jwt));
        result.put("subject",create("/api/subjects",Map.of("subjectName","Programming","subjectCode","CS","semesterId",result.get("semester")),jwt));
        result.put("class",create("/api/classes",Map.of("className","Unit","subjectId",result.get("subject")),jwt));
        return result;
    }
    Map<String,Object> body(String name,List<Long> parents) {
        Map<String,Object> result=new HashMap<>();result.put("topicName",name);result.put("description","Explanation");
        result.put("lectureUrl","https://example.com/lecture");result.put("notesUrl",null);result.put("prerequisiteTopicIds",parents);return result;
    }
    Long topic(String name,List<Long> parents) { return topic(name,parents,tree.get("class"),token); }
    Long topic(String name,List<Long> parents,Long classId,String jwt) {
        var data=body(name,parents);data.put("classId",classId);
        return expect(call(HttpMethod.POST,"/api/topics",jwt,data),201).get("topic").get("id").asLong();
    }
    ResponseEntity<JsonNode> add(Long topic,List<Long> parents,String jwt) {return call(HttpMethod.POST,"/api/topics/"+topic+"/dependencies",jwt,Map.of("prerequisiteTopicIds",parents));}
    List<String> rows() {
        var result=new ArrayList<String>();
        for(String table:List.of("topics","topic_dependencies"))result.addAll(admin.queryForList("select row_to_json(t)::text from learning."+table+" t order by 1",String.class));
        return result;
    }
    void authenticate() {SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(decoder.decode(token),List.of(new SimpleGrantedAuthority("ROLE_TEACHER"))));}

    @Test void topicCrudAndPublicReadsWorkOverHttp() {
        Long a=topic("Basics",List.of());Long b=topic("Trees",List.of(a));
        var detail=expect(call(HttpMethod.GET,"/api/topics/"+b,null,null),200);
        assertThat(detail.get("topic").get("id").isTextual()).isTrue();
        assertThat(detail.get("prerequisites")).hasSize(1);
        assertThat(detail.toString()).doesNotContain("password","teacherId","hibernateLazyInitializer");
        expect(call(HttpMethod.PUT,"/api/topics/"+b,token,body("Updated",List.of())),200);
        assertThat(admin.queryForObject("select topic_name from learning.topics where topic_id=?",String.class,b)).isEqualTo("Updated");
        assertThat(expect(call(HttpMethod.GET,"/api/topics/"+b+"/dependencies",null,null),200)).isEmpty();
        expect(call(HttpMethod.DELETE,"/api/topics/"+b,token,null),204);
        expect(call(HttpMethod.GET,"/api/topics/"+b,null,null),404);
        assertThat(admin.queryForObject("select count(*) from learning.topics where topic_id=?",Integer.class,a)).isEqualTo(1);
    }
    @Test void diamondGraphIsRecursiveUniqueAndPrerequisiteFirst() {
        Long a=topic("A",List.of());Long b=topic("B",List.of(a));Long c=topic("C",List.of(a));Long d=topic("D",List.of(b,c));
        topic("Unrelated",List.of());
        var graph=expect(call(HttpMethod.GET,"/api/topics/"+d+"/graph",null,null),200);
        assertThat(graph.get("nodes")).hasSize(4);assertThat(graph.get("edges")).hasSize(4);
        List<String> order=new ArrayList<>();graph.get("learningOrder").forEach(n->order.add(n.asText()));
        assertThat(order).doesNotHaveDuplicates().containsExactly(a.toString(),b.toString(),c.toString(),d.toString());
        Set<String> edges=new HashSet<>();graph.get("edges").forEach(e->{
            edges.add(e.get("source").asText()+":"+e.get("target").asText());
            assertThat(order.indexOf(e.get("source").asText())).isLessThan(order.indexOf(e.get("target").asText()));
        });assertThat(edges).hasSize(4);
        var single=expect(call(HttpMethod.GET,"/api/topics/"+a+"/graph",null,null),200);
        assertThat(single.get("nodes")).hasSize(1);assertThat(single.get("edges")).isEmpty();
        assertThat(single.get("learningOrder").get(0).asText()).isEqualTo(a.toString());
    }
    @Test void sameBatchCrossSemesterDependenciesAreAllowed() {
        Long a=topic("Earlier",List.of());
        Long semester=create("/api/batches/"+tree.get("batch")+"/semesters",Map.of("semesterNumber",2),token);
        Long subject=create("/api/subjects",Map.of("subjectName","Advanced","subjectCode","CS2","semesterId",semester),token);
        Long unit=create("/api/classes",Map.of("className","Advanced unit","subjectId",subject),token);
        Long b=topic("Later",List.of(a),unit,token);
        assertThat(expect(call(HttpMethod.GET,"/api/topics/"+b+"/graph",null,null),200).get("nodes")).hasSize(2);
    }
    @Test void selfCyclesAndIndirectCyclesRollback() {
        Long a=topic("A",List.of());Long b=topic("B",List.of(a));Long c=topic("C",List.of(b));var before=rows();
        expect(add(a,List.of(a),token),409);expect(add(a,List.of(c),token),409);
        expect(call(HttpMethod.PUT,"/api/topics/"+a,token,body("Should roll back",List.of(c))),409);
        assertThat(rows()).isEqualTo(before);
    }
    @Test void replacementFailureRestoresOldEdgesAndScalarValues() {
        Long a=topic("A",List.of());Long b=topic("B",List.of(a));Long c=topic("C",List.of(b));var before=rows();
        expect(call(HttpMethod.PUT,"/api/topics/"+b,token,body("No",List.of(c))),409);
        assertThat(rows()).isEqualTo(before);
        expect(call(HttpMethod.PUT,"/api/topics/"+b,token,body("Yes",List.of())),200);
        assertThat(expect(call(HttpMethod.GET,"/api/topics/"+b+"/dependencies",null,null),200)).isEmpty();
    }
    @Test void ownershipAndCrossBatchViolationsDoNotWrite() {
        Long a=topic("A",List.of());Long foreign=topic("Foreign",List.of(),other.get("class"),otherToken);
        var second=tree("Other batch same teacher",token);Long cross=topic("Cross",List.of(),second.get("class"),token);
        var before=rows();
        expect(add(a,List.of(foreign),token),403);expect(add(foreign,List.of(a),token),403);expect(add(a,List.of(cross),token),409);
        expect(call(HttpMethod.PUT,"/api/topics/"+foreign,token,body("No",List.of())),403);
        expect(call(HttpMethod.DELETE,"/api/topics/"+foreign,token,null),403);
        var data=body("No",List.of());data.put("classId",other.get("class"));expect(call(HttpMethod.POST,"/api/topics",token,data),403);
        data=body("No",List.of(foreign));data.put("classId",tree.get("class"));expect(call(HttpMethod.POST,"/api/topics",token,data),403);
        assertThat(rows()).isEqualTo(before);
    }
    @Test void duplicatesAndInvalidCollectionsAreRejectedAtomically() {
        Long a=topic("A",List.of());Long b=topic("B",List.of());Long c=topic("C",List.of(a));var before=rows();
        expect(add(c,List.of(a),token),409);expect(add(c,List.of(b,a),token),409);
        expect(add(c,List.of(b,b),token),400);expect(add(c,List.of(),token),400);
        expect(add(c,Collections.nCopies(101,b),token),400);
        expect(add(c,List.of(Long.MAX_VALUE),token),403);
        expect(call(HttpMethod.POST,"/api/topics/"+c+"/dependencies",token,Map.of("prerequisiteTopicIds",Arrays.asList(a,null))),400);
        var data=body(" a ",List.of());data.put("classId",tree.get("class"));expect(call(HttpMethod.POST,"/api/topics",token,data),409);
        assertThat(rows()).isEqualTo(before);
    }
    @Test void invalidUrlsAndOwnershipInjectionAreRejected() {
        var before=rows();
        for(String url:List.of("javascript:alert(1)","https:///missing-host","https://user:password@example.com","http://example.com:99999","https://example.com/a b")) {
            var data=body("No",List.of());data.put("classId",tree.get("class"));data.put("lectureUrl",url);
            expect(call(HttpMethod.POST,"/api/topics",token,data),400);
        }
        var data=body("No",List.of());data.put("classId",tree.get("class"));data.put("teacherId",teacher);expect(call(HttpMethod.POST,"/api/topics",token,data),400);
        data=body("No",List.of());data.put("classId",tree.get("class"));data.put("topicName","x".repeat(201));expect(call(HttpMethod.POST,"/api/topics",token,data),400);
        data=body("No",List.of());data.put("classId",tree.get("class"));data.put("description","x".repeat(20001));expect(call(HttpMethod.POST,"/api/topics",token,data),400);
        assertThat(rows()).isEqualTo(before);
    }
    @Test void deletingEdgesAndTopicsPreservesOtherNodes() {
        Long a=topic("A",List.of());Long b=topic("B",List.of(a));
        var edges=expect(call(HttpMethod.GET,"/api/topics/"+b+"/dependencies",null,null),200);String edge=edges.get(0).get("id").asText();
        expect(call(HttpMethod.DELETE,"/api/dependencies/"+edge,otherToken,null),403);
        expect(call(HttpMethod.DELETE,"/api/dependencies/"+edge,token,null),204);
        expect(add(b,List.of(a),token),201);
        expect(call(HttpMethod.DELETE,"/api/topics/"+a,token,null),204);
        expect(call(HttpMethod.GET,"/api/topics/"+b,null,null),200);
        assertThat(expect(call(HttpMethod.GET,"/api/topics/"+b+"/dependencies",null,null),200)).isEmpty();
    }
    @Test void publicPaginationMissingResourcesAndAnonymousWrites() {
        Long a=topic("Alpha",List.of());topic("Beta",List.of());
        var page=expect(call(HttpMethod.GET,"/api/classes/"+tree.get("class")+"/topics?size=1&page=1",null,null),200);
        assertThat(page.get("totalElements").asInt()).isEqualTo(2);assertThat(page.get("items").get(0).get("topicName").asText()).isEqualTo("Beta");
        expect(call(HttpMethod.GET,"/api/classes/"+tree.get("class")+"/topics?size=101",null,null),400);
        expect(call(HttpMethod.GET,"/api/topics/9223372036854775807/graph",null,null),404);
        expect(call(HttpMethod.GET,"/api/classes/9223372036854775807/topics",null,null),404);
        var before=rows();var data=body("No",List.of());data.put("classId",tree.get("class"));
        expect(call(HttpMethod.POST,"/api/topics",null,data),401);expect(call(HttpMethod.PUT,"/api/topics/"+a,null,body("No",List.of())),401);
        expect(call(HttpMethod.DELETE,"/api/topics/"+a,null,null),401);expect(add(a,List.of(a),null),401);
        expect(call(HttpMethod.DELETE,"/api/dependencies/1",null,null),401);
        expect(call(HttpMethod.GET,"/api/topics/"+a,"invalid-token",null),401);assertThat(rows()).isEqualTo(before);
    }
    @Test void concurrentOppositeEdgesCannotCommitACycle() throws Exception {
        Long a=topic("A",List.of());Long b=topic("B",List.of());var latch=new CountDownLatch(1);var pool=Executors.newFixedThreadPool(2);
        try {
            var first=pool.submit(()->{latch.await();return add(a,List.of(b),token).getStatusCode().value();});
            var second=pool.submit(()->{latch.await();return add(b,List.of(a),token).getStatusCode().value();});latch.countDown();
            assertThat(List.of(first.get(30,TimeUnit.SECONDS),second.get(30,TimeUnit.SECONDS))).containsExactlyInAnyOrder(201,409);
            assertThat(admin.queryForObject("select count(*) from learning.topic_dependencies where topic_id in (?,?)",Integer.class,a,b)).isEqualTo(1);
        } finally {pool.shutdownNow();}
    }
    @Test void concurrentDuplicateEdgesHaveOneWinner() throws Exception {
        Long a=topic("A",List.of());Long b=topic("B",List.of());var latch=new CountDownLatch(1);var pool=Executors.newFixedThreadPool(2);
        try {
            Callable<Integer> task=()->{latch.await();return add(b,List.of(a),token).getStatusCode().value();};
            var first=pool.submit(task);var second=pool.submit(task);latch.countDown();
            assertThat(List.of(first.get(30,TimeUnit.SECONDS),second.get(30,TimeUnit.SECONDS))).containsExactlyInAnyOrder(201,409);
        } finally {pool.shutdownNow();}
    }
    @Test void servicesRequireAuthenticationAndVerifyOwnedParents() {
        var request=new Create("No","",null,null,tree.get("class"),List.of());var before=rows();
        assertThatThrownBy(()->service.create(request)).isInstanceOf(org.springframework.security.core.AuthenticationException.class);
        authenticate();
        assertThatThrownBy(()->service.create(new Create("No","",null,null,other.get("class"),List.of())))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        assertThat(rows()).isEqualTo(before);
    }
    @Test void retryReexecutesWholeTransactionsAndRollsBackFailedAttempts() {
        var calls=new AtomicInteger();
        Long id=transactions.execute(()->{
            assertThat(runtimeJdbc.queryForObject("show transaction_isolation",String.class)).isEqualTo("serializable");
            Long inserted=runtimeJdbc.queryForObject("insert into learning.topics(topic_name,class_id) values ('Retried',?) returning topic_id",Long.class,tree.get("class"));
            if(calls.incrementAndGet()<3) throw new org.springframework.dao.DataAccessResourceFailureException("test serialization failure",new java.sql.SQLException("test","40001"));
            return inserted;
        });
        assertThat(calls.get()).isEqualTo(3);
        assertThat(admin.queryForObject("select count(*) from learning.topics where class_id=? and topic_name='Retried'",Integer.class,tree.get("class"))).isEqualTo(1);
        assertThat(id).isPositive();
        var before=rows();calls.set(0);
        assertThatThrownBy(()->transactions.execute(()->{
            runtimeJdbc.update("insert into learning.topics(topic_name,class_id) values ('Exhausted',?)",tree.get("class"));
            calls.incrementAndGet();throw new org.springframework.dao.DataAccessResourceFailureException("test",new java.sql.SQLException("test","40001"));
        })).isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        assertThat(calls.get()).isEqualTo(3);assertThat(rows()).isEqualTo(before);
    }

    @Test void deeperChainsAreRetrievedWithoutDuplicateNodes() {
        Long previous=topic("Level 0",List.of());
        for(int i=1;i<=25;i++) previous=topic("Level "+i,List.of(previous));
        var response=expect(call(HttpMethod.GET,"/api/topics/"+previous+"/graph",null,null),200);
        assertThat(response.get("nodes")).hasSize(26);assertThat(response.get("edges")).hasSize(25);
        assertThat(response.get("learningOrder").get(25).asText()).isEqualTo(previous.toString());
    }
    @Test void cumulativePrerequisiteLimitIsEnforced() {
        Long target=topic("Target",List.of());
        List<Long> parents=admin.queryForList("insert into learning.topics(topic_name,class_id) select 'Parent '||n,? from generate_series(1,101) n returning topic_id",Long.class,tree.get("class"));
        expect(add(target,parents.subList(0,100),token),201);
        var before=rows();expect(add(target,List.of(parents.get(100)),token),422);assertThat(rows()).isEqualTo(before);
    }
    @Test void graphLimitRejectsOversizedClosureWithoutReturningPartialGraph() {
        Long target=topic("Target",List.of());
        List<Long> parents=admin.queryForList("insert into learning.topics(topic_name,class_id) select 'Leaf '||n,? from generate_series(1,1000) n returning topic_id",Long.class,tree.get("class"));
        // Construct a legacy/imported oversized graph through real SQL fixtures, bypassing API's direct-parent limit.
        transactions.execute(()->{
            runtimeJdbc.batchUpdate("insert into learning.topic_dependencies(topic_id,prerequisite_topic_id) values (?,?)",
                    parents.stream().map(id->new Object[]{target,id}).toList());return null;
        });
        var before=rows();var response=expect(call(HttpMethod.GET,"/api/topics/"+target+"/graph",null,null),422);
        assertThat(response.has("nodes")).isFalse();assertThat(rows()).isEqualTo(before);
    }
}
