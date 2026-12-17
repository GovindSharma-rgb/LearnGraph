package com.college.learning.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
@Table(name = "topics", schema = "learning")
@AttributeOverride(name = "id", column = @Column(name = "topic_id"))
public class Topic extends PersistentEntity {
    @NotBlank
    @Size(max = 200)
    @Column(name = "topic_name", nullable = false, length = 200)
    private String topicName;

    @NotNull
    @Size(max = 20000)
    @Column(name = "description", nullable = false, columnDefinition = "text")
    private String description = "";

    @Size(max = 2048)
    @Pattern(regexp = "^https?://[^\\s]+$", message = "must be an HTTP or HTTPS URL")
    @Column(name = "lecture_url", nullable = true, length = 2048)
    private String lectureUrl;

    @Size(max = 2048)
    @Pattern(regexp = "^https?://[^\\s]+$", message = "must be an HTTP or HTTPS URL")
    @Column(name = "notes_url", nullable = true, length = 2048)
    private String notesUrl;

    @NotNull
    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "class_id", nullable = false, updatable = false)
    private SubjectClass subjectClass;

    protected Topic() {}

    public Topic(String topicName, String description, String lectureUrl, String notesUrl, SubjectClass subjectClass) {
        this.topicName = topicName;
        this.description = description;
        this.lectureUrl = lectureUrl;
        this.notesUrl = notesUrl;
        this.subjectClass = subjectClass;
    }

    public String getTopicName() { return topicName; }
    public String getDescription() { return description; }
    public String getLectureUrl() { return lectureUrl; }
    public String getNotesUrl() { return notesUrl; }
    public SubjectClass getSubjectClass() { return subjectClass; }
    public void setTopicName(String topicName) { this.topicName = topicName; }
    public void setDescription(String description) { this.description = description; }
    public void setLectureUrl(String lectureUrl) { this.lectureUrl = lectureUrl; }
    public void setNotesUrl(String notesUrl) { this.notesUrl = notesUrl; }
}
