package com.college.learning.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
@Table(name = "batch_semesters", schema = "learning")
@AttributeOverride(name = "id", column = @Column(name = "semester_id"))
public class BatchSemester extends PersistentEntity {
    @NotNull
    @Positive
    @Column(name = "semester_number", nullable = false)
    private Short semesterNumber;

    @NotNull
    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "batch_id", nullable = false, updatable = false)
    private Batch batch;

    protected BatchSemester() {}

    public BatchSemester(Short semesterNumber, Batch batch) {
        this.semesterNumber = semesterNumber;
        this.batch = batch;
    }

    public Short getSemesterNumber() { return semesterNumber; }
    public Batch getBatch() { return batch; }
    public void setSemesterNumber(Short semesterNumber) { this.semesterNumber = semesterNumber; }
}
