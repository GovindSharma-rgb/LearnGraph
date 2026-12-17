package com.college.learning.service;

import com.college.learning.dto.CurriculumDtos.*;
import com.college.learning.entity.Batch;
import com.college.learning.repository.*;
import com.college.learning.security.CurrentTeacher;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;

@Service @Validated @Transactional(readOnly=true)
public class BatchService {
    private final BatchRepository batches;
    private final TeacherRepository teachers;
    private final CurrentTeacher current;
    public BatchService(BatchRepository batches, TeacherRepository teachers, CurrentTeacher current) {
        this.batches=batches; this.teachers=teachers; this.current=current;
    }
    public PageResponse<BatchResponse> list(int page, int size) {
        return PageResponse.from(batches.findAll(CurriculumSupport.page(page,size)
                .withSort(Sort.by("batchName").ascending().and(Sort.by("id")))).map(this::response));
    }
    @PreAuthorize("hasRole('TEACHER')")
    public PageResponse<BatchResponse> mine(int page,int size) {
        return PageResponse.from(batches.findByTeacher_IdOrderByBatchNameAscIdAsc(current.id(),CurriculumSupport.page(page,size)).map(this::response));
    }
    @Transactional @PreAuthorize("hasRole('TEACHER')")
    public BatchResponse create(@NotNull @Valid BatchWrite request) {
        var teacher=teachers.findById(current.id()).orElseThrow(CurriculumSupport::denied);
        return response(batches.saveAndFlush(new Batch(request.batchName().trim(),teacher)));
    }
    @Transactional @PreAuthorize("hasRole('TEACHER')")
    public BatchResponse update(@NotNull @Positive Long id,@NotNull @Valid BatchWrite request) {
        var batch=batches.findOwnedById(id,current.id()).orElseThrow(CurriculumSupport::denied);
        batch.setBatchName(request.batchName().trim()); batches.flush(); return response(batch);
    }
    @Transactional @PreAuthorize("hasRole('TEACHER')")
    public void delete(@NotNull @Positive Long id) {
        if (batches.deleteOwnedById(id,current.id()) != 1) throw CurriculumSupport.denied();
    }
    private BatchResponse response(Batch b) {
        return new BatchResponse(b.getId().toString(),b.getBatchName(),b.getCreatedAt(),b.getUpdatedAt());
    }
}
