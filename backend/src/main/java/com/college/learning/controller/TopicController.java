package com.college.learning.controller;

import com.college.learning.dto.TopicDtos.*;
import com.college.learning.dto.CurriculumDtos.PageResponse;
import com.college.learning.service.TopicService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
public class TopicController {
    private final TopicService service;
    public TopicController(TopicService service) { this.service=service; }
    @GetMapping("/api/classes/{classId}/topics")
    public PageResponse<Summary> list(@PathVariable Long classId,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size) { return service.list(classId,page,size); }
    @GetMapping("/api/topics/{id}") public Detail get(@PathVariable Long id) { return service.get(id); }
    @GetMapping("/api/topics/{id}/dependencies") public List<Dependency> dependencies(@PathVariable Long id) { return service.prerequisites(id); }
    @GetMapping("/api/topics/{id}/graph") public Graph graph(@PathVariable Long id) { return service.graph(id); }
    @PostMapping("/api/topics") @ResponseStatus(HttpStatus.CREATED)
    public Detail create(@Valid @RequestBody Create request) { return service.create(request); }
    @PutMapping("/api/topics/{id}") public Detail update(@PathVariable Long id,@Valid @RequestBody Update request) { return service.update(id,request); }
    @DeleteMapping("/api/topics/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) { service.delete(id); }
    @PostMapping("/api/topics/{id}/dependencies") @ResponseStatus(HttpStatus.CREATED)
    public List<Dependency> add(@PathVariable Long id,@Valid @RequestBody AddDependencies request) { return service.addDependencies(id,request); }
    @DeleteMapping("/api/dependencies/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteDependency(@PathVariable Long id) { service.deleteDependency(id); }
}
