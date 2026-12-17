package com.college.learning.controller;

import com.college.learning.dto.CurriculumDtos.*;
import com.college.learning.service.SubjectClassService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
public class SubjectClassController {
    private final SubjectClassService service;
    public SubjectClassController(SubjectClassService service) { this.service=service; }
    @GetMapping("/api/subjects/{subjectId}/classes")
    public PageResponse<ClassResponse> list(@PathVariable Long subjectId,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size) { return service.list(subjectId,page,size); }
    @PostMapping("/api/classes") @ResponseStatus(HttpStatus.CREATED)
    public ClassResponse create(@Valid @RequestBody ClassCreate request) { return service.create(request); }
    @PutMapping("/api/classes/{id}")
    public ClassResponse update(@PathVariable Long id,@Valid @RequestBody ClassUpdate request) { return service.update(id,request); }
    @DeleteMapping("/api/classes/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) { service.delete(id); }
}
