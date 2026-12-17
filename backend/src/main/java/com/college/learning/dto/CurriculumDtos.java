package com.college.learning.dto;

import java.time.Instant;
import java.util.List;
import jakarta.validation.constraints.*;
import org.springframework.data.domain.Page;

public final class CurriculumDtos {
    private CurriculumDtos() {}
    public interface WriteRequest {}
    public record BatchWrite(@NotBlank @Size(max=120) String batchName) implements WriteRequest {}
    public record SemesterWrite(@NotNull @Min(1) @Max(32767) Integer semesterNumber) implements WriteRequest {}
    public record SubjectCreate(@NotBlank @Size(max=160) String subjectName,
            @NotBlank @Size(max=40) String subjectCode, @NotNull @Positive Long semesterId) implements WriteRequest {}
    public record SubjectUpdate(@NotBlank @Size(max=160) String subjectName,
            @NotBlank @Size(max=40) String subjectCode) implements WriteRequest {}
    public record ClassCreate(@NotBlank @Size(max=160) String className,
            @NotNull @Positive Long subjectId) implements WriteRequest {}
    public record ClassUpdate(@NotBlank @Size(max=160) String className) implements WriteRequest {}
    public record BatchResponse(String id, String batchName, Instant createdAt, Instant updatedAt) {}
    public record SemesterResponse(String id, String batchId, short semesterNumber, Instant createdAt, Instant updatedAt) {}
    public record SubjectResponse(String id, String semesterId, String subjectName, String subjectCode, Instant createdAt, Instant updatedAt) {}
    public record ClassResponse(String id, String subjectId, String className, Instant createdAt, Instant updatedAt) {}
    public record PageResponse<T>(List<T> items, int page, int size, long totalElements, int totalPages) {
        public static <T> PageResponse<T> from(Page<T> data) {
            return new PageResponse<>(List.copyOf(data.getContent()), data.getNumber(), data.getSize(), data.getTotalElements(), data.getTotalPages());
        }
    }
}
