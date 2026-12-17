package com.college.learning.security;

import com.college.learning.repository.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Use in service method authorization for parent IDs supplied in future create/update DTOs. */
@Component("ownership")
@Transactional(readOnly = true)
public class Ownership {
    private final BatchRepository batches;
    private final BatchSemesterRepository semesters;
    private final SubjectRepository subjects;
    private final SubjectClassRepository classes;
    private final TopicRepository topics;
    private final TopicDependencyRepository dependencies;
    public Ownership(BatchRepository b, BatchSemesterRepository s, SubjectRepository u,
            SubjectClassRepository c, TopicRepository t, TopicDependencyRepository d) {
        batches=b; semesters=s; subjects=u; classes=c; topics=t; dependencies=d;
    }
    public boolean owns(Authentication auth, String resource, Long id) {
        if (!(auth instanceof JwtAuthenticationToken jwt) || !auth.isAuthenticated() || id == null) return false;
        if (auth.getAuthorities().stream().noneMatch(a -> a.getAuthority().equals("ROLE_TEACHER"))) return false;
        long teacherId;
        try { teacherId = Long.parseLong(jwt.getToken().getSubject()); }
        catch (RuntimeException invalid) { return false; }
        return switch(resource) {
            case "batches" -> batches.findOwnedById(id, teacherId).isPresent();
            case "semesters" -> semesters.findOwnedById(id, teacherId).isPresent();
            case "subjects" -> subjects.findOwnedById(id, teacherId).isPresent();
            case "classes" -> classes.findOwnedById(id, teacherId).isPresent();
            case "topics" -> topics.findOwnedById(id, teacherId).isPresent();
            case "dependencies" -> dependencies.findOwnedById(id, teacherId).isPresent();
            default -> false;
        };
    }
}
