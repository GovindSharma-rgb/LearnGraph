package com.college.learning.repository;

import java.util.Optional;
import com.college.learning.entity.BatchSemester;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.repository.query.Param;

public interface BatchSemesterRepository extends JpaRepository<BatchSemester, Long> {
    Page<BatchSemester> findByBatch_IdOrderBySemesterNumberAscIdAsc(Long batchId, Pageable pageable);

    @Query("select e from BatchSemester e where e.id = :id and e.batch.teacher.id = :teacherId")
    Optional<BatchSemester> findOwnedById(@Param("id") Long id, @Param("teacherId") Long teacherId);

    /** Flush pending edits, let PostgreSQL cascade, then discard stale managed children. */
    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from BatchSemester e where e.id in (select owned.id from BatchSemester owned where owned.id = :id and owned.batch.teacher.id = :teacherId)")
    int deleteOwnedById(@Param("id") Long id, @Param("teacherId") Long teacherId);
}
