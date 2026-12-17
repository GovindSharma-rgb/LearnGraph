package com.college.learning.repository;

import java.util.List;
import java.util.Optional;
import com.college.learning.entity.TopicDependency;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** All dependency writes require a surrounding SERIALIZABLE service transaction. */
public interface TopicDependencyRepository extends JpaRepository<TopicDependency, Long> {
    @EntityGraph(attributePaths = {"topic", "prerequisiteTopic"})
    List<TopicDependency> findByTopic_IdOrderByIdAsc(Long topicId);

    @EntityGraph(attributePaths = {"topic", "prerequisiteTopic"})
    List<TopicDependency> findByPrerequisiteTopic_IdOrderByIdAsc(Long prerequisiteId);

    boolean existsByTopic_IdAndPrerequisiteTopic_Id(Long topicId, Long prerequisiteId);

    @Query("select d from TopicDependency d where d.id = :id and d.topic.subjectClass.subject.semester.batch.teacher.id = :teacherId")
    Optional<TopicDependency> findOwnedById(@Param("id") Long id, @Param("teacherId") Long teacherId);

    @org.springframework.data.jpa.repository.Modifying(flushAutomatically=true)
    @Query("delete from TopicDependency d where d.topic.id = :topicId")
    int deleteForTopic(@Param("topicId") Long topicId);
}
