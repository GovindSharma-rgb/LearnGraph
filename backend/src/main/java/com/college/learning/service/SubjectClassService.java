package com.college.learning.service;

import com.college.learning.dto.CurriculumDtos.*;
import com.college.learning.entity.SubjectClass;
import com.college.learning.repository.*;
import com.college.learning.security.CurrentTeacher;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;

@Service @Validated @Transactional(readOnly=true)
public class SubjectClassService {
    private final SubjectClassRepository repository;
    private final SubjectRepository parents;
    private final CurrentTeacher current;
    public SubjectClassService(SubjectClassRepository repository,SubjectRepository parents,CurrentTeacher current) {
        this.repository=repository; this.parents=parents; this.current=current;
    }
    public PageResponse<ClassResponse> list(@NotNull @Positive Long parentId,int page,int size) {
        var pageable=CurriculumSupport.page(page,size);
        if (!parents.existsById(parentId)) throw CurriculumSupport.missing();
        return PageResponse.from(repository.findBySubject_IdOrderByClassNameAscIdAsc(parentId,pageable).map(this::response));
    }
    @Transactional @PreAuthorize("hasRole('TEACHER')")
    public ClassResponse create(@NotNull @Valid ClassCreate request) {
        var parent=parents.findOwnedById(request.subjectId(),current.id()).orElseThrow(CurriculumSupport::denied);
        return response(repository.saveAndFlush(new SubjectClass(request.className().trim(),parent)));
    }
    @Transactional @PreAuthorize("hasRole('TEACHER')")
    public ClassResponse update(@NotNull @Positive Long id,@NotNull @Valid ClassUpdate request) {
        var item=repository.findOwnedById(id,current.id()).orElseThrow(CurriculumSupport::denied);
        item.setClassName(request.className().trim());
        repository.flush(); return response(item);
    }
    @Transactional @PreAuthorize("hasRole('TEACHER')")
    public void delete(@NotNull @Positive Long id) {
        if (repository.deleteOwnedById(id,current.id()) != 1) throw CurriculumSupport.denied();
    }
    private ClassResponse response(SubjectClass item) {
        return new ClassResponse(item.getId().toString(),item.getSubject().getId().toString(),item.getClassName(),item.getCreatedAt(),item.getUpdatedAt());
    }
}
