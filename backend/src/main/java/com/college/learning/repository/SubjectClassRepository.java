package com.college.learning.repository;

import java.util.Optional;
import com.college.learning.entity.SubjectClass;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.repository.query.Param;

public interface SubjectClassRepository extends JpaRepository<SubjectClass, Long> {
    Page<SubjectClass> findBySubject_IdOrderByClassNameAscIdAsc(Long subjectId, Pageable pageable);

    @Query("select e from SubjectClass e where e.id = :id and e.subject.semester.batch.teacher.id = :teacherId")
    Optional<SubjectClass> findOwnedById(@Param("id") Long id, @Param("teacherId") Long teacherId);

    /** Flush pending edits, let PostgreSQL cascade, then discard stale managed children. */
    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from SubjectClass e where e.id in (select owned.id from SubjectClass owned where owned.id = :id and owned.subject.semester.batch.teacher.id = :teacherId)")
    int deleteOwnedById(@Param("id") Long id, @Param("teacherId") Long teacherId);
}
