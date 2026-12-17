package com.college.learning.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
@Table(name = "topic_dependencies", schema = "learning")
@AttributeOverride(name = "id", column = @Column(name = "dependency_id"))
public class TopicDependency extends PersistentEntity {
    @NotNull
    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "topic_id", nullable = false, updatable = false)
    private Topic topic;

    @NotNull
    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "prerequisite_topic_id", nullable = false, updatable = false)
    private Topic prerequisiteTopic;

    protected TopicDependency() {}

    public TopicDependency(Topic topic, Topic prerequisiteTopic) {
        this.topic = topic;
        this.prerequisiteTopic = prerequisiteTopic;
    }

    public Topic getTopic() { return topic; }
    public Topic getPrerequisiteTopic() { return prerequisiteTopic; }
}
