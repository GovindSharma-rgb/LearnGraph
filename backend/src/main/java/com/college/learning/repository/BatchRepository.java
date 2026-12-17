package com.college.learning.repository;

import java.util.Optional;
import com.college.learning.entity.Batch;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.repository.query.Param;

public interface BatchRepository extends JpaRepository<Batch, Long> {
    Page<Batch> findByTeacher_IdOrderByBatchNameAscIdAsc(Long teacherId, Pageable pageable);

    @Query("select e from Batch e where e.id = :id and e.teacher.id = :teacherId")
    Optional<Batch> findOwnedById(@Param("id") Long id, @Param("teacherId") Long teacherId);

    /** Flush pending edits, let PostgreSQL cascade, then discard stale managed children. */
    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from Batch e where e.id in (select owned.id from Batch owned where owned.id = :id and owned.teacher.id = :teacherId)")
    int deleteOwnedById(@Param("id") Long id, @Param("teacherId") Long teacherId);
}
