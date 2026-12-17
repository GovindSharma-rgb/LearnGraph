package com.college.learning.controller;

import com.college.learning.dto.CurriculumDtos.*;
import com.college.learning.service.SemesterService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
public class SemesterController {
    private final SemesterService service;
    public SemesterController(SemesterService service) { this.service=service; }
    @GetMapping("/api/batches/{batchId}/semesters")
    public PageResponse<SemesterResponse> list(@PathVariable Long batchId,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size) { return service.list(batchId,page,size); }
    @PostMapping("/api/batches/{batchId}/semesters") @ResponseStatus(HttpStatus.CREATED)
    public SemesterResponse create(@PathVariable Long batchId,@Valid @RequestBody SemesterWrite request) { return service.create(batchId,request); }
    @PutMapping("/api/semesters/{id}")
    public SemesterResponse update(@PathVariable Long id,@Valid @RequestBody SemesterWrite request) { return service.update(id,request); }
    @DeleteMapping("/api/semesters/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) { service.delete(id); }
}
