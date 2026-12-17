package com.college.learning.controller;

import com.college.learning.dto.CurriculumDtos.*;
import com.college.learning.service.SubjectService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
public class SubjectController {
    private final SubjectService service;
    public SubjectController(SubjectService service) { this.service=service; }
    @GetMapping("/api/semesters/{semesterId}/subjects")
    public PageResponse<SubjectResponse> list(@PathVariable Long semesterId,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size) { return service.list(semesterId,page,size); }
    @PostMapping("/api/subjects") @ResponseStatus(HttpStatus.CREATED)
    public SubjectResponse create(@Valid @RequestBody SubjectCreate request) { return service.create(request); }
    @PutMapping("/api/subjects/{id}")
    public SubjectResponse update(@PathVariable Long id,@Valid @RequestBody SubjectUpdate request) { return service.update(id,request); }
    @DeleteMapping("/api/subjects/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) { service.delete(id); }
}
