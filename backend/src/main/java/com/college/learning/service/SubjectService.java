package com.college.learning.service;

import com.college.learning.dto.CurriculumDtos.*;
import com.college.learning.entity.Subject;
import com.college.learning.repository.*;
import com.college.learning.security.CurrentTeacher;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;

@Service @Validated @Transactional(readOnly=true)
public class SubjectService {
    private final SubjectRepository repository;
    private final BatchSemesterRepository parents;
    private final CurrentTeacher current;
    public SubjectService(SubjectRepository repository,BatchSemesterRepository parents,CurrentTeacher current) {
        this.repository=repository; this.parents=parents; this.current=current;
    }
    public PageResponse<SubjectResponse> list(@NotNull @Positive Long parentId,int page,int size) {
        var pageable=CurriculumSupport.page(page,size);
        if (!parents.existsById(parentId)) throw CurriculumSupport.missing();
        return PageResponse.from(repository.findBySemester_IdOrderBySubjectNameAscIdAsc(parentId,pageable).map(this::response));
    }
    @Transactional @PreAuthorize("hasRole('TEACHER')")
    public SubjectResponse create(@NotNull @Valid SubjectCreate request) {
        var parent=parents.findOwnedById(request.semesterId(),current.id()).orElseThrow(CurriculumSupport::denied);
        return response(repository.saveAndFlush(new Subject(request.subjectName().trim(),request.subjectCode().trim(),parent)));
    }
    @Transactional @PreAuthorize("hasRole('TEACHER')")
    public SubjectResponse update(@NotNull @Positive Long id,@NotNull @Valid SubjectUpdate request) {
        var item=repository.findOwnedById(id,current.id()).orElseThrow(CurriculumSupport::denied);
        item.setSubjectName(request.subjectName().trim()); item.setSubjectCode(request.subjectCode().trim());
        repository.flush(); return response(item);
    }
    @Transactional @PreAuthorize("hasRole('TEACHER')")
    public void delete(@NotNull @Positive Long id) {
        if (repository.deleteOwnedById(id,current.id()) != 1) throw CurriculumSupport.denied();
    }
    private SubjectResponse response(Subject item) {
        return new SubjectResponse(item.getId().toString(),item.getSemester().getId().toString(),item.getSubjectName(),item.getSubjectCode(),item.getCreatedAt(),item.getUpdatedAt());
    }
}
