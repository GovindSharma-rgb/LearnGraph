package com.college.learning.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
@Table(name = "subjects", schema = "learning")
@AttributeOverride(name = "id", column = @Column(name = "subject_id"))
public class Subject extends PersistentEntity {
    @NotBlank
    @Size(max = 160)
    @Column(name = "subject_name", nullable = false, length = 160)
    private String subjectName;

    @NotBlank
    @Size(max = 40)
    @Column(name = "subject_code", nullable = false, length = 40)
    private String subjectCode;

    @NotNull
    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "semester_id", nullable = false, updatable = false)
    private BatchSemester semester;

    protected Subject() {}

    public Subject(String subjectName, String subjectCode, BatchSemester semester) {
        this.subjectName = subjectName;
        this.subjectCode = subjectCode;
        this.semester = semester;
    }

    public String getSubjectName() { return subjectName; }
    public String getSubjectCode() { return subjectCode; }
    public BatchSemester getSemester() { return semester; }
    public void setSubjectName(String subjectName) { this.subjectName = subjectName; }
    public void setSubjectCode(String subjectCode) { this.subjectCode = subjectCode; }
}
