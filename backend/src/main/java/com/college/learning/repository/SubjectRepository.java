package com.college.learning.repository;

import java.util.Optional;
import com.college.learning.entity.Subject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.repository.query.Param;

public interface SubjectRepository extends JpaRepository<Subject, Long> {
    Page<Subject> findBySemester_IdOrderBySubjectNameAscIdAsc(Long semesterId, Pageable pageable);

    @Query("select e from Subject e where e.id = :id and e.semester.batch.teacher.id = :teacherId")
    Optional<Subject> findOwnedById(@Param("id") Long id, @Param("teacherId") Long teacherId);

    /** Flush pending edits, let PostgreSQL cascade, then discard stale managed children. */
    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from Subject e where e.id in (select owned.id from Subject owned where owned.id = :id and owned.semester.batch.teacher.id = :teacherId)")
    int deleteOwnedById(@Param("id") Long id, @Param("teacherId") Long teacherId);
}
