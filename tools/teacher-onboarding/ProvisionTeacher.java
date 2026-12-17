package com.college.learning.config;

import com.college.learning.entity.Teacher;
import com.college.learning.dto.LoginRequest;
import jakarta.validation.Validation;
import java.nio.charset.StandardCharsets;
import java.sql.*;
import java.util.*;

/** Offline administrative helper. No web endpoint and no schema/grant changes. */
class ProvisionTeacher {
  public static void main(String[] args) {
    // Suppress ORM/driver diagnostics: constraint errors can contain bound values.
    ((ch.qos.logback.classic.LoggerContext) org.slf4j.LoggerFactory.getILoggerFactory()).reset();
    ((ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME)).setLevel(ch.qos.logback.classic.Level.OFF);
    java.util.logging.Logger.getLogger("org.postgresql").setLevel(java.util.logging.Level.OFF);
    if (args.length == 1 && args[0].equals("--self-test")) {
      // Offline regression test: same launcher and configured factory as creation.
      var encoder = new SecurityConfig().passwordEncoder();
      String disposable = UUID.randomUUID().toString();
      String hash = encoder.encode(disposable);
      if (!hash.startsWith("$2a$12$") || !encoder.matches(disposable, hash)
          || encoder.matches(disposable + "wrong", hash)
          || ProvisionTeacher.class.getClassLoader() != SecurityConfig.class.getClassLoader())
        throw new IllegalStateException("Offline encoder regression failed.");
      System.out.println("OFFLINE PASSED: configured BCrypt strength 12; matching password accepted; incorrect password rejected; shared class loader. No database access.");
      return;
    }
    boolean create = args.length == 1 && args[0].equals("--create");
    if (args.length != 1 || (!create && !args[0].equals("--check"))) { System.out.println("Use --check or --create."); System.exit(2); }
    String code = System.getenv("PROVISION_TEACHER_CODE"), name = System.getenv("PROVISION_TEACHER_NAME"), email = System.getenv("PROVISION_TEACHER_EMAIL");
    String password = System.getenv("PROVISION_TEACHER_PASSWORD");
    try (var factory = Validation.buildDefaultValidatorFactory()) {
      var validator = factory.getValidator();
      var teacher = new Teacher(code, name, email, null);
      for (String property : List.of("teacherCode", "teacherName", "email")) {
        if (!validator.validateProperty(teacher, property).isEmpty()) throw new IllegalArgumentException("Invalid " + property);
      }
      if (create && (!validator.validate(new LoginRequest(code, password)).isEmpty() || password.getBytes(StandardCharsets.UTF_8).length > 72))
        throw new IllegalArgumentException("Password must satisfy the existing nonblank, 72-character and 72-byte limits.");
      Properties properties = new Properties();
      properties.setProperty("user", System.getenv("PROVISION_DB_USERNAME"));
      properties.setProperty("password", System.getenv("PROVISION_DB_PASSWORD"));
      properties.setProperty("connectTimeout", "10"); properties.setProperty("socketTimeout", "20");
      if (!create) properties.setProperty("options", "-c default_transaction_read_only=on");
      try (Connection connection = DriverManager.getConnection(System.getenv("PROVISION_DB_URL"), properties)) {
        connection.setAutoCommit(false);
        if (!create) connection.setReadOnly(true);
        try {
          try (PreparedStatement query = connection.prepareStatement("SELECT EXISTS(SELECT 1 FROM learning.teachers WHERE lower(btrim(teacher_code))=lower(btrim(?))), EXISTS(SELECT 1 FROM learning.teachers WHERE lower(btrim(email))=lower(btrim(?)))")) {
            query.setString(1, code); query.setString(2, email);
            try (ResultSet rows = query.executeQuery()) {
              rows.next();
              if (rows.getBoolean(1) || rows.getBoolean(2)) throw new IllegalArgumentException("Teacher ID or email already exists; nothing was changed.");
            }
          }
          if (!create) { connection.rollback(); System.out.println("CHECK PASSED: fields valid; Teacher ID and email are available. No database write."); return; }
          String hash = new SecurityConfig().passwordEncoder().encode(password);
          connection.rollback();
          long id;
          // Use the existing JPA entity and repository; do not add runtime write privileges.
          var settings = new org.hibernate.cfg.Configuration().addAnnotatedClass(Teacher.class);
          settings.setProperty("hibernate.connection.url", System.getenv("PROVISION_DB_URL"));
          settings.setProperty("hibernate.connection.username", System.getenv("PROVISION_DB_USERNAME"));
          settings.setProperty("hibernate.connection.password", System.getenv("PROVISION_DB_PASSWORD"));
          settings.setProperty("hibernate.hbm2ddl.auto", "validate");
          settings.setProperty("hibernate.show_sql", "false");
          try (var sessions = settings.buildSessionFactory(); var em = sessions.createEntityManager()) {
            var transaction = em.getTransaction();
            transaction.begin();
            try {
              var repository = new org.springframework.data.jpa.repository.support.JpaRepositoryFactory(em)
                  .getRepository(com.college.learning.repository.TeacherRepository.class);
              if (repository.findByTeacherCode(code).isPresent()
                  || em.createQuery("select count(t) from Teacher t where lower(t.email)=lower(:email)", Long.class)
                       .setParameter("email", email).getSingleResult() != 0)
                throw new IllegalArgumentException("Teacher ID or email already exists; nothing was changed.");
              var account = new Teacher(code, name, email, hash);
              em.persist(account);
              em.flush();
              id = account.getId();
              transaction.commit();
            } catch (Exception failure) {
              if (transaction.isActive()) transaction.rollback();
              throw failure;
            }
          }
          System.out.println("CREATED: one teacher account committed; no existing account or database role changed.");
          connection.setReadOnly(true);
          try (PreparedStatement verify = connection.prepareStatement("SELECT teacher_name=?, email=?, password_hash=?, (SELECT count(*) FROM learning.teachers WHERE lower(btrim(teacher_code))=lower(btrim(?)))=1 FROM learning.teachers WHERE teacher_id=?")) {
            verify.setString(1,name); verify.setString(2,email); verify.setString(3,hash); verify.setString(4,code); verify.setLong(5,id);
            try (ResultSet rows = verify.executeQuery()) {
              if (!rows.next() || !rows.getBoolean(1) || !rows.getBoolean(2) || !rows.getBoolean(3) || !rows.getBoolean(4)) throw new IllegalStateException("Post-commit verification failed; do not retry creation.");
            }
          }
          connection.rollback();
          System.out.println("VERIFIED: required information and BCrypt hash stored; exactly one matching teacher.");
        } catch (Exception failure) { connection.rollback(); throw failure; }
      }
    } catch (SQLException failure) {
      System.out.println("Database operation failed; SQLSTATE=" + failure.getSQLState() + ". Never retry blindly after a connection failure during commit."); System.exit(2);
    } catch (IllegalArgumentException failure) {
      System.out.println("Invalid input or duplicate account. No diagnostic values displayed; inspect state read-only before retrying."); System.exit(2);
    } catch (Exception failure) {
      System.out.println("Provisioning or verification failed. Inspect state read-only before retrying; no exception details displayed."); System.exit(2);
    }
  }
}
