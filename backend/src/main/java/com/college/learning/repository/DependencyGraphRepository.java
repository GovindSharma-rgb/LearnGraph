package com.college.learning.repository;

import com.college.learning.dto.TopicDtos.*;
import javax.sql.DataSource;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class DependencyGraphRepository {
    private static final String CLOSURE="""
        with recursive ancestors(id) as (
          select cast(:root as bigint)
          union
          select d.prerequisite_topic_id from learning.topic_dependencies d join ancestors a on d.topic_id=a.id
        )
        """;
    private final NamedParameterJdbcTemplate jdbc;
    public DependencyGraphRepository(DataSource source) {
        var template=new JdbcTemplate(source);
        template.setQueryTimeout(5);
        jdbc=new NamedParameterJdbcTemplate(template);
    }
    public boolean reaches(Long root,Long target) {
        return Boolean.TRUE.equals(jdbc.queryForObject(CLOSURE+"select exists(select 1 from ancestors where id=:target)",
                Map.of("root",root,"target",target),Boolean.class));
    }
    public List<Node> nodes(Long root) {
        return jdbc.query(CLOSURE+"""
            select t.topic_id,t.class_id,t.topic_name from ancestors a
            join learning.topics t on t.topic_id=a.id order by t.topic_id limit 1001
            """,Map.of("root",root),(rs,n)->new Node(rs.getString(1),rs.getString(2),rs.getString(3)));
    }
    public List<Edge> edges(List<Long> nodes) {
        return jdbc.query("""
            select dependency_id,prerequisite_topic_id,topic_id from learning.topic_dependencies
            where topic_id in (:ids) order by dependency_id limit 10001
            """,Map.of("ids",nodes),(rs,n)->new Edge(rs.getString(1),rs.getString(2),rs.getString(3)));
    }
}
