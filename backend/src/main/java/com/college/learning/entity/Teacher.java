package com.college.learning.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
@Table(name = "teachers", schema = "learning")
@AttributeOverride(name = "id", column = @Column(name = "teacher_id"))
public class Teacher extends PersistentEntity {
    @NotBlank
    @Size(max = 64)
    @Column(name = "teacher_code", nullable = false, length = 64)
    private String teacherCode;

    @NotBlank
    @Size(max = 160)
    @Column(name = "teacher_name", nullable = false, length = 160)
    private String teacherName;

    @NotBlank
    @Size(max = 254)
    @Email
    @Pattern(regexp = "^\\S(?:.*\\S)?$", message = "must not have surrounding whitespace")
    @Column(name = "email", nullable = false, length = 254)
    private String email;

    @NotBlank
    @Size(max = 60)
    @JsonIgnore
    @Pattern(regexp = "^\\$2[aby]\\$[0-9]{2}\\$[./A-Za-z0-9]{53}$")
    @Column(name = "password_hash", nullable = false, length = 60)
    private String passwordHash;

    protected Teacher() {}

    public Teacher(String teacherCode, String teacherName, String email, String passwordHash) {
        this.teacherCode = teacherCode;
        this.teacherName = teacherName;
        this.email = email;
        this.passwordHash = passwordHash;
    }

    public String getTeacherCode() { return teacherCode; }
    public String getTeacherName() { return teacherName; }
    public String getEmail() { return email; }
    public String getPasswordHash() { return passwordHash; }
}
