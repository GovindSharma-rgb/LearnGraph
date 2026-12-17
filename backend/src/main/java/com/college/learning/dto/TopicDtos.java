package com.college.learning.dto;

import com.college.learning.dto.CurriculumDtos.WriteRequest;
import com.college.learning.validation.HttpResourceUrl;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;

public final class TopicDtos {
    private TopicDtos() {}
    public record Create(@NotBlank @Size(max=200) String topicName,
            @NotNull @Size(max=20000) String description,
            @Size(max=2048) @HttpResourceUrl String lectureUrl,
            @Size(max=2048) @HttpResourceUrl String notesUrl,
            @NotNull @Positive Long classId,
            @NotNull @Size(max=100) List<@NotNull @Positive Long> prerequisiteTopicIds) implements WriteRequest {}
    public record Update(@NotBlank @Size(max=200) String topicName,
            @NotNull @Size(max=20000) String description,
            @Size(max=2048) @HttpResourceUrl String lectureUrl,
            @Size(max=2048) @HttpResourceUrl String notesUrl,
            @NotNull @Size(max=100) List<@NotNull @Positive Long> prerequisiteTopicIds) implements WriteRequest {}
    public record AddDependencies(@NotEmpty @Size(max=100) List<@NotNull @Positive Long> prerequisiteTopicIds) implements WriteRequest {}
    public record Summary(String id,String classId,String topicName,String description,String lectureUrl,String notesUrl,Instant createdAt,Instant updatedAt) {}
    public record Detail(Summary topic,List<Dependency> prerequisites) {}
    public record Dependency(String id,String topicId,String prerequisiteTopicId,String prerequisiteTopicName) {}
    public record Node(String id,String classId,String topicName) {}
    public record Edge(String id,String source,String target) {}
    public record Graph(String targetTopicId,List<Node> nodes,List<Edge> edges,List<String> learningOrder) {}
}
