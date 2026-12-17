package com.college.learning.exception;

import java.util.Map;
import jakarta.validation.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.bind.MissingServletRequestParameterException;

@RestControllerAdvice
public class CurriculumErrors {
    @ExceptionHandler({ConstraintViolationException.class, MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class})
    ResponseEntity<Map<String,String>> invalid() {
        return ResponseEntity.badRequest().body(Map.of("code","INVALID_REQUEST","message","Invalid request fields"));
    }
    @ExceptionHandler({DataIntegrityViolationException.class, org.springframework.dao.OptimisticLockingFailureException.class})
    ResponseEntity<Map<String,String>> conflict() {
        return ResponseEntity.status(409).body(Map.of("code","CONFLICT","message","The request conflicts with existing curriculum data"));
    }

    @ExceptionHandler(org.springframework.dao.QueryTimeoutException.class)
    ResponseEntity<Map<String,String>> timeout() {
        return ResponseEntity.status(503).body(Map.of("code","QUERY_TIMEOUT","message","Request could not be completed; try again later"));
    }
}
