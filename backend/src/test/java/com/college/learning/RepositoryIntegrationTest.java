package com.college.learning;

import com.college.learning.entity.*;
import com.college.learning.repository.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import jakarta.validation.Validator;
import org.hibernate.Hibernate;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@Transactional(isolation = Isolation.SERIALIZABLE)
class RepositoryIntegrationTest {
    @Autowired TeacherRepository teachers;
    @Autowired BatchRepository batches;
    @Autowired BatchSemesterRepository semesters;
    @Autowired SubjectRepository subjects;
    @Autowired SubjectClassRepository classes;
    @Autowired TopicRepository topics;
    @Autowired TopicDependencyRepository dependencies;
    @Autowired EntityManager em;
    @Autowired ObjectMapper mapper;
    @Autowired Validator validator;
    static JdbcTemplate admin;
    static Long teacherId;
    static Long otherTeacherId;
    static String teacherCode;

    @BeforeAll
    static void provisionTeachers() {
        admin = new JdbcTemplate(new DriverManagerDataSource(System.getenv("DB_URL"),
                System.getenv("DB_MIGRATION_USERNAME"), System.getenv("DB_MIGRATION_PASSWORD")));
        teacherCode = "jpa-" + UUID.randomUUID();
        teacherId = insertTeacher(teacherCode);
        otherTeacherId = insertTeacher(teacherCode + "-other");
    }

    private static Long insertTeacher(String code) {
        return admin.queryForObject("""
                insert into learning.teachers(teacher_code, teacher_name, email, password_hash)
                values (?, 'JPA Test Teacher', ?, ?) returning teacher_id
                """, Long.class, code, code + "@example.invalid", "$2b$12$" + "A".repeat(53));
    }

    @AfterAll
    static void removeTeachers() {
        // Each test transaction rolls back before this runs. Never truncate shared tables.
        if (admin != null) admin.update("delete from learning.teachers where teacher_id in (?, ?)", teacherId, otherTeacherId);
    }

    record Curriculum(Batch batch, BatchSemester semester, Subject subject, SubjectClass unit) {}

    Curriculum curriculum(Long owner, String name) {
        var batch = batches.saveAndFlush(new Batch(name, teachers.findById(owner).orElseThrow()));
        var semester = semesters.saveAndFlush(new BatchSemester((short) 1, batch));
        var subject = subjects.saveAndFlush(new Subject("Programming", "CS101", semester));
        var unit = classes.saveAndFlush(new SubjectClass("Foundations", subject));
        return new Curriculum(batch, semester, subject, unit);
    }

    Topic topic(String name, SubjectClass unit) {
        return topics.saveAndFlush(new Topic(name, "Description", "https://example.com/lecture",
                "https://example.com/notes", unit));
    }

    @Test
    void allMappingsRoundTripAndScopedQueriesSeparateTeachers() {
        var c = curriculum(teacherId, "Batch A");
        var t = topic("Recursion", c.unit());
        var other = curriculum(otherTeacherId, "Batch B");
        var otherTopic = topic("Other", other.unit());
        em.clear();
        assertThat(teachers.findByTeacherCode("  " + teacherCode.toUpperCase() + " ")).get()
                .extracting(Teacher::getId).isEqualTo(teacherId);
        assertThat(topics.findById(t.getId()).orElseThrow().getSubjectClass().getSubject()
                .getSemester().getBatch().getTeacher().getId()).isEqualTo(teacherId);
        var page = PageRequest.of(0, 10);
        assertThat(batches.findByTeacher_IdOrderByBatchNameAscIdAsc(teacherId, page).getContent())
                .extracting(Batch::getId).containsExactly(c.batch().getId());
        assertThat(semesters.findByBatch_IdOrderBySemesterNumberAscIdAsc(c.batch().getId(), page).getContent())
                .extracting(BatchSemester::getId).containsExactly(c.semester().getId());
        assertThat(subjects.findBySemester_IdOrderBySubjectNameAscIdAsc(c.semester().getId(), page).getContent())
                .extracting(Subject::getId).containsExactly(c.subject().getId());
        assertThat(classes.findBySubject_IdOrderByClassNameAscIdAsc(c.subject().getId(), page).getContent())
                .extracting(SubjectClass::getId).containsExactly(c.unit().getId());
        assertThat(topics.findBySubjectClass_IdOrderByTopicNameAscIdAsc(c.unit().getId(), page).getContent())
                .extracting(Topic::getId).containsExactly(t.getId());
        assertThat(batches.findOwnedById(c.batch().getId(), teacherId)).isPresent();
        assertThat(semesters.findOwnedById(c.semester().getId(), teacherId)).isPresent();
        assertThat(subjects.findOwnedById(c.subject().getId(), teacherId)).isPresent();
        assertThat(classes.findOwnedById(c.unit().getId(), teacherId)).isPresent();
        assertThat(topics.findOwnedById(t.getId(), teacherId)).isPresent();
        assertThat(batches.findOwnedById(c.batch().getId(), otherTeacherId)).isEmpty();
        assertThat(semesters.findOwnedById(c.semester().getId(), otherTeacherId)).isEmpty();
        assertThat(subjects.findOwnedById(c.subject().getId(), otherTeacherId)).isEmpty();
        assertThat(classes.findOwnedById(c.unit().getId(), otherTeacherId)).isEmpty();
        assertThat(topics.findOwnedById(otherTopic.getId(), teacherId)).isEmpty();
    }

    @Test
    void updatesAndDatabaseGeneratedTimestampsStaySynchronized() {
        var c = curriculum(teacherId, "Original");
        var t = topic("Original topic", c.unit());
        var created = t.getCreatedAt();
        var updated = t.getUpdatedAt();
        assertThat(created).isNotNull();
        c.batch().setBatchName("Updated batch");
        c.semester().setSemesterNumber((short) 2);
        c.subject().setSubjectCode("CS102");
        c.unit().setClassName("Updated unit");
        t.setTopicName("Updated topic");
        t.setDescription("Updated text");
        t.setLectureUrl(null);
        t.setNotesUrl(null);
        em.flush();
        assertThat(t.getCreatedAt()).isEqualTo(created);
        assertThat(t.getUpdatedAt()).isAfter(updated);
        em.clear();
        var loaded = topics.findById(t.getId()).orElseThrow();
        assertThat(loaded.getTopicName()).isEqualTo("Updated topic");
        assertThat(loaded.getLectureUrl()).isNull();
        assertThat(loaded.getDescription()).isEqualTo("Updated text");
        assertThat(loaded.getSubjectClass().getClassName()).isEqualTo("Updated unit");
        assertThat(subjects.findById(c.subject().getId()).orElseThrow().getSubjectCode()).isEqualTo("CS102");
        assertThat(semesters.findById(c.semester().getId()).orElseThrow().getSemesterNumber()).isEqualTo((short) 2);
        assertThat(batches.findById(c.batch().getId()).orElseThrow().getBatchName()).isEqualTo("Updated batch");
    }

    @Test
    void lazyAssociationsAndSensitiveFieldsAreNotSerialized() throws Exception {
        var c = curriculum(teacherId, "Lazy");
        var t = topic("Target", c.unit());
        em.clear();
        var loaded = topics.findById(t.getId()).orElseThrow();
        assertThat(Hibernate.isInitialized(loaded.getSubjectClass())).isFalse();
        em.detach(loaded);
        var json = mapper.readTree(mapper.writeValueAsString(loaded));
        assertThat(json.has("subjectClass")).isFalse();
        assertThat(json.get("id").asText()).isEqualTo(t.getId().toString());
        assertThat(Hibernate.isInitialized(loaded.getSubjectClass())).isFalse();
        var teacherJson = mapper.readTree(mapper.writeValueAsString(teachers.findById(teacherId).orElseThrow()));
        assertThat(teacherJson.has("passwordHash")).isFalse();
    }

    @Test
    void dependencyFetchPlanSupportsMultipleParentsAndSharedPrerequisites() throws Exception {
        var c = curriculum(teacherId, "Graph");
        var a = topic("Basics", c.unit());
        var b = topic("Recursion", c.unit());
        var target = topic("Trees", c.unit());
        dependencies.saveAndFlush(new TopicDependency(b, a));
        var edge = dependencies.saveAndFlush(new TopicDependency(target, a));
        dependencies.saveAndFlush(new TopicDependency(target, b));
        em.clear();
        var lazyEdge = dependencies.findById(edge.getId()).orElseThrow();
        assertThat(Hibernate.isInitialized(lazyEdge.getTopic())).isFalse();
        assertThat(Hibernate.isInitialized(lazyEdge.getPrerequisiteTopic())).isFalse();
        em.clear();
        var incoming = dependencies.findByTopic_IdOrderByIdAsc(target.getId());
        assertThat(incoming).hasSize(2);
        assertThat(incoming).allSatisfy(d -> {
            assertThat(Hibernate.isInitialized(d.getPrerequisiteTopic())).isTrue();
            assertThat(Hibernate.isInitialized(d.getTopic())).isTrue();
        });
        assertThat(dependencies.findByPrerequisiteTopic_IdOrderByIdAsc(a.getId())).hasSize(2);
        assertThat(dependencies.existsByTopic_IdAndPrerequisiteTopic_Id(target.getId(), a.getId())).isTrue();
        assertThat(dependencies.findOwnedById(edge.getId(), teacherId)).isPresent();
        assertThat(dependencies.findOwnedById(edge.getId(), otherTeacherId)).isEmpty();
        assertThat(mapper.readTree(mapper.writeValueAsString(incoming.getFirst())).has("prerequisiteTopic")).isFalse();
        dependencies.deleteById(edge.getId());
        dependencies.flush();
        em.clear();
        assertThat(dependencies.existsByTopic_IdAndPrerequisiteTopic_Id(target.getId(), a.getId())).isFalse();
        assertThat(topics.existsById(a.getId())).isTrue();
    }

    @Test
    void databaseCascadeDeletesOnlyTheRequestedSubtree() {
        var c = curriculum(teacherId, "Delete");
        var keep = curriculum(teacherId, "Keep");
        var a = topic("A", c.unit());
        var b = topic("B", c.unit());
        dependencies.saveAndFlush(new TopicDependency(b, a));
        assertThat(topics.deleteOwnedById(a.getId(), otherTeacherId)).isZero();
        assertThat(topics.deleteOwnedById(a.getId(), teacherId)).isEqualTo(1);
        assertThat(dependencies.findByTopic_IdOrderByIdAsc(b.getId())).isEmpty();
        assertThat(topics.existsById(b.getId())).isTrue();
        assertThat(batches.deleteOwnedById(c.batch().getId(), otherTeacherId)).isZero();
        assertThat(batches.deleteOwnedById(c.batch().getId(), teacherId)).isEqualTo(1);
        assertThat(semesters.existsById(c.semester().getId())).isFalse();
        assertThat(subjects.existsById(c.subject().getId())).isFalse();
        assertThat(classes.existsById(c.unit().getId())).isFalse();
        assertThat(topics.existsById(b.getId())).isFalse();
        assertThat(batches.existsById(keep.batch().getId())).isTrue();
        assertThat(teachers.findById(teacherId)).isPresent();
    }

    @Test
    void beanValidationRejectsInvalidFieldsBeforePersistence() {
        var c = curriculum(teacherId, "Validation");
        var invalid = new Topic(" ", "x".repeat(20001), "javascript:alert(1)", null, c.unit());
        assertThat(validator.validate(invalid)).extracting(v -> v.getPropertyPath().toString())
                .contains("topicName", "description", "lectureUrl");
        assertThat(validator.validate(new BatchSemester((short) 0, c.batch()))).isNotEmpty();
        assertThat(validator.validate(new Teacher("code", "Name", "bad-email", "plaintext"))).hasSizeGreaterThanOrEqualTo(2);
        assertThatThrownBy(() -> topics.saveAndFlush(invalid)).isInstanceOf(jakarta.validation.ConstraintViolationException.class);
    }

    @Test
    void normalizedUniqueIndexIsEnforcedThroughRepository() {
        var c = curriculum(teacherId, "Unique");
        topic("Trees", c.unit());
        assertThatThrownBy(() -> topic(" trees ", c.unit()))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    @Test
    void cycleIsRejectedThroughDependencyRepository() {
        var c = curriculum(teacherId, "Cycle");
        var a = topic("A", c.unit());
        var b = topic("B", c.unit());
        dependencies.saveAndFlush(new TopicDependency(b, a));
        assertThatThrownBy(() -> dependencies.saveAndFlush(new TopicDependency(a, b)))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    @Test
    void crossBatchDependencyIsRejectedThroughRepository() {
        var first = curriculum(teacherId, "First");
        var second = curriculum(teacherId, "Second");
        var a = topic("A", first.unit());
        var b = topic("B", second.unit());
        assertThatThrownBy(() -> dependencies.saveAndFlush(new TopicDependency(b, a)))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    @Test
    void intermediateRepositoriesDeleteWithOwnershipChecks() {
        var c = curriculum(teacherId, "Intermediate deletion");
        topic("Child", c.unit());
        assertThat(classes.deleteOwnedById(c.unit().getId(), otherTeacherId)).isZero();
        assertThat(classes.deleteOwnedById(c.unit().getId(), teacherId)).isEqualTo(1);
        assertThat(topics.findBySubjectClass_IdOrderByTopicNameAscIdAsc(c.unit().getId(), PageRequest.of(0, 10))).isEmpty();
        assertThat(subjects.deleteOwnedById(c.subject().getId(), otherTeacherId)).isZero();
        assertThat(subjects.deleteOwnedById(c.subject().getId(), teacherId)).isEqualTo(1);
        assertThat(semesters.deleteOwnedById(c.semester().getId(), otherTeacherId)).isZero();
        assertThat(semesters.deleteOwnedById(c.semester().getId(), teacherId)).isEqualTo(1);
        assertThat(batches.existsById(c.batch().getId())).isTrue();
    }
}
