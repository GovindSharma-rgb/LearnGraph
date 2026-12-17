package com.college.learning.service;

import com.college.learning.dto.CurriculumDtos.*;
import com.college.learning.entity.BatchSemester;
import com.college.learning.repository.*;
import com.college.learning.security.CurrentTeacher;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;

@Service @Validated @Transactional(readOnly=true)
public class SemesterService {
    private final BatchSemesterRepository repository;
    private final BatchRepository parents;
    private final CurrentTeacher current;
    public SemesterService(BatchSemesterRepository repository,BatchRepository parents,CurrentTeacher current) {
        this.repository=repository; this.parents=parents; this.current=current;
    }
    public PageResponse<SemesterResponse> list(@NotNull @Positive Long parentId,int page,int size) {
        var pageable=CurriculumSupport.page(page,size);
        if (!parents.existsById(parentId)) throw CurriculumSupport.missing();
        return PageResponse.from(repository.findByBatch_IdOrderBySemesterNumberAscIdAsc(parentId,pageable).map(this::response));
    }
    @Transactional @PreAuthorize("hasRole('TEACHER')")
    public SemesterResponse create(@NotNull @Positive Long batchId, @NotNull @Valid SemesterWrite request) {
        var parent=parents.findOwnedById(batchId,current.id()).orElseThrow(CurriculumSupport::denied);
        return response(repository.saveAndFlush(new BatchSemester(request.semesterNumber().shortValue(),parent)));
    }
    @Transactional @PreAuthorize("hasRole('TEACHER')")
    public SemesterResponse update(@NotNull @Positive Long id,@NotNull @Valid SemesterWrite request) {
        var item=repository.findOwnedById(id,current.id()).orElseThrow(CurriculumSupport::denied);
        item.setSemesterNumber(request.semesterNumber().shortValue());
        repository.flush(); return response(item);
    }
    @Transactional @PreAuthorize("hasRole('TEACHER')")
    public void delete(@NotNull @Positive Long id) {
        if (repository.deleteOwnedById(id,current.id()) != 1) throw CurriculumSupport.denied();
    }
    private SemesterResponse response(BatchSemester item) {
        return new SemesterResponse(item.getId().toString(),item.getBatch().getId().toString(),item.getSemesterNumber(),item.getCreatedAt(),item.getUpdatedAt());
    }
}
