package com.college.learning.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
@Table(name = "subject_classes", schema = "learning")
@AttributeOverride(name = "id", column = @Column(name = "class_id"))
public class SubjectClass extends PersistentEntity {
    @NotBlank
    @Size(max = 160)
    @Column(name = "class_name", nullable = false, length = 160)
    private String className;

    @NotNull
    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "subject_id", nullable = false, updatable = false)
    private Subject subject;

    protected SubjectClass() {}

    public SubjectClass(String className, Subject subject) {
        this.className = className;
        this.subject = subject;
    }

    public String getClassName() { return className; }
    public Subject getSubject() { return subject; }
    public void setClassName(String className) { this.className = className; }
}
