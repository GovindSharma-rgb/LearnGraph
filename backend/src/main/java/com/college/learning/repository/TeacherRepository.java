package com.college.learning.repository;

import java.util.Optional;
import com.college.learning.entity.Teacher;
import org.springframework.data.repository.Repository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

/** Runtime database privileges permit teacher reads only. Provisioning is administrative. */
@Transactional(readOnly = true)
public interface TeacherRepository extends Repository<Teacher, Long> {
    Optional<Teacher> findById(Long id);

    @Query("select t from Teacher t where lower(trim(t.teacherCode)) = lower(trim(:code))")
    Optional<Teacher> findByTeacherCode(@Param("code") String code);
}
