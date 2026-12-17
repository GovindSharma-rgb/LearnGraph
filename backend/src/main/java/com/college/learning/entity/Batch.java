package com.college.learning.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
@Table(name = "batches", schema = "learning")
@AttributeOverride(name = "id", column = @Column(name = "batch_id"))
public class Batch extends PersistentEntity {
    @NotBlank
    @Size(max = 120)
    @Column(name = "batch_name", nullable = false, length = 120)
    private String batchName;

    @NotNull
    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "teacher_id", nullable = false, updatable = false)
    private Teacher teacher;

    protected Batch() {}

    public Batch(String batchName, Teacher teacher) {
        this.batchName = batchName;
        this.teacher = teacher;
    }

    public String getBatchName() { return batchName; }
    public Teacher getTeacher() { return teacher; }
    public void setBatchName(String batchName) { this.batchName = batchName; }
}
