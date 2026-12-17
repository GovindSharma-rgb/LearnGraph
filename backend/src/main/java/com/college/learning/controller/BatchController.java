package com.college.learning.controller;

import com.college.learning.dto.CurriculumDtos.*;
import com.college.learning.service.BatchService;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
public class BatchController {
    private final BatchService service;
    public BatchController(BatchService service) { this.service=service; }
    @GetMapping("/api/batches")
    public PageResponse<BatchResponse> list(@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size) { return service.list(page,size); }
    @GetMapping("/api/teacher/batches")
    public PageResponse<BatchResponse> mine(@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size) { return service.mine(page,size); }
    @PostMapping("/api/batches") @ResponseStatus(HttpStatus.CREATED)
    public BatchResponse create(@Valid @RequestBody BatchWrite request) { return service.create(request); }
    @PutMapping("/api/batches/{id}")
    public BatchResponse update(@PathVariable Long id,@Valid @RequestBody BatchWrite request) { return service.update(id,request); }
    @DeleteMapping("/api/batches/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) { service.delete(id); }
}
