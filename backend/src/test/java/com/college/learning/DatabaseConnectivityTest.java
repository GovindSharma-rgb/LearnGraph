package com.college.learning;

import java.nio.charset.StandardCharsets;
import java.sql.DriverManager;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// Requires a real, disposable PostgreSQL instance with the local roles provisioned.
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class DatabaseConnectivityTest {
    @Autowired DataSource dataSource;
    @Autowired Flyway flyway;
    @Autowired TestRestTemplate http;

    @Test
    void migrationsAreValidAndRestartDoesNotReapplyThem() {
        flyway.validate();
        assertThat(flyway.info().pending()).isEmpty();
        assertThat(flyway.migrate().migrationsExecuted).isZero();
        var jdbc = new JdbcTemplate(dataSource);
        assertThat(jdbc.queryForObject("select count(*) from information_schema.tables where table_schema = 'learning'", Integer.class))
                .isEqualTo(7);
    }

    @Test
    void runtimeRoleCanReadButCannotProvisionTeachersOrAlterSchema() {
        var jdbc = new JdbcTemplate(dataSource);
        assertThat(jdbc.queryForObject("select count(*) from learning.teachers", Long.class)).isNotNegative();
        assertThat(jdbc.queryForObject("select has_schema_privilege(current_user, 'learning', 'CREATE')", Boolean.class)).isFalse();
        assertThat(jdbc.queryForObject("select has_table_privilege(current_user, 'learning.teachers', 'INSERT')", Boolean.class)).isFalse();
        assertThatThrownBy(() -> jdbc.update("insert into learning.teachers(teacher_code) values ('denied')"))
                .rootCause().isInstanceOf(java.sql.SQLException.class)
                .extracting(error -> ((java.sql.SQLException) error).getSQLState()).isEqualTo("42501");
    }

    @Test
    void databaseConstraintsPassWithRolledBackFixtures() throws Exception {
        var sql = new ClassPathResource("database-tests/schema_checks.sql")
                .getContentAsString(StandardCharsets.UTF_8);
        try (var connection = DriverManager.getConnection(System.getenv("DB_URL"),
                System.getenv("DB_MIGRATION_USERNAME"), System.getenv("DB_MIGRATION_PASSWORD"));
             var statement = connection.createStatement()) {
            statement.execute(sql);
        }
    }

    @Test
    void healthChecksDatabaseWithoutExposingConnectionDetails() {
        var response = http.getForEntity("/actuator/health", String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isEqualTo("{\"status\":\"UP\"}");
        assertThat(http.getForEntity("/actuator/env", String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }
}
