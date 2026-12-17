package com.college.learning.service;

import com.college.learning.dto.TopicDtos.*;
import com.college.learning.dto.CurriculumDtos.PageResponse;
import com.college.learning.entity.*;
import com.college.learning.repository.*;
import com.college.learning.security.CurrentTeacher;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.server.ResponseStatusException;

@Service @Validated
public class TopicService {
    private final TopicRepository topics;
    private final SubjectClassRepository classes;
    private final TopicDependencyRepository dependencies;
    private final DependencyGraphRepository graph;
    private final CurrentTeacher current;
    private final SerializableTransactions writes;
    public TopicService(TopicRepository topics,SubjectClassRepository classes,TopicDependencyRepository dependencies,
            DependencyGraphRepository graph,CurrentTeacher current,SerializableTransactions writes) {
        this.topics=topics;this.classes=classes;this.dependencies=dependencies;this.graph=graph;this.current=current;this.writes=writes;
    }
    @Transactional(readOnly=true)
    public PageResponse<Summary> list(@NotNull @Positive Long classId,int page,int size) {
        var pageable=CurriculumSupport.page(page,size);
        if(!classes.existsById(classId)) throw CurriculumSupport.missing();
        return PageResponse.from(topics.findBySubjectClass_IdOrderByTopicNameAscIdAsc(classId,pageable).map(this::summary));
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Detail get(@NotNull @Positive Long id) {
        var topic=topics.findById(id).orElseThrow(CurriculumSupport::missing);
        return detail(topic);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public List<Dependency> prerequisites(@NotNull @Positive Long id) {
        if(!topics.existsById(id)) throw CurriculumSupport.missing();
        return edges(id);
    }
    @PreAuthorize("hasRole('TEACHER')")
    public Detail create(@NotNull @Valid Create request) {
        long teacher=current.id();
        return writes.execute(()->{
            var parent=classes.findOwnedById(request.classId(),teacher).orElseThrow(CurriculumSupport::denied);
            validateUnique(request.prerequisiteTopicIds());
            var topic=topics.saveAndFlush(new Topic(request.topicName().trim(),request.description(),request.lectureUrl(),request.notesUrl(),parent));
            add(topic,request.prerequisiteTopicIds(),teacher);
            return detail(topic);
        });
    }
    @PreAuthorize("hasRole('TEACHER')")
    public Detail update(@NotNull @Positive Long id,@NotNull @Valid Update request) {
        long teacher=current.id();
        return writes.execute(()->{
            var topic=owned(id,teacher);
            validateUnique(request.prerequisiteTopicIds());
            // Full replacement and scalar changes are atomic. Failure restores old edges and content.
            dependencies.deleteForTopic(id);
            topic.setTopicName(request.topicName().trim());topic.setDescription(request.description());
            topic.setLectureUrl(request.lectureUrl());topic.setNotesUrl(request.notesUrl());
            topics.flush();
            add(topic,request.prerequisiteTopicIds(),teacher);
            return detail(topic);
        });
    }
    @PreAuthorize("hasRole('TEACHER')")
    public void delete(@NotNull @Positive Long id) {
        long teacher=current.id();
        writes.execute(()->{
            if(topics.deleteOwnedById(id,teacher)!=1) throw CurriculumSupport.denied();
            return null;
        });
    }
    @PreAuthorize("hasRole('TEACHER')")
    public List<Dependency> addDependencies(@NotNull @Positive Long id,@NotNull @Valid AddDependencies request) {
        long teacher=current.id();
        return writes.execute(()->{
            var topic=owned(id,teacher);
            validateUnique(request.prerequisiteTopicIds());
            if(dependencies.findByTopic_IdOrderByIdAsc(id).size()+request.prerequisiteTopicIds().size()>100)
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);
            add(topic,request.prerequisiteTopicIds(),teacher);
            return edges(id);
        });
    }
    @PreAuthorize("hasRole('TEACHER')")
    public void deleteDependency(@NotNull @Positive Long id) {
        long teacher=current.id();
        writes.execute(()->{
            var edge=dependencies.findOwnedById(id,teacher).orElseThrow(CurriculumSupport::denied);
            dependencies.delete(edge);dependencies.flush();return null;
        });
    }
    private Topic owned(Long id,long teacher) { return topics.findOwnedById(id,teacher).orElseThrow(CurriculumSupport::denied); }
    private void validateUnique(List<Long> ids) {
        if(new HashSet<>(ids).size()!=ids.size()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
    private long batch(Topic topic) { return topic.getSubjectClass().getSubject().getSemester().getBatch().getId(); }
    private void add(Topic topic,List<Long> ids,long teacher) {
        for(Long id:ids) {
            var prerequisite=owned(id,teacher);
            if(batch(topic)!=batch(prerequisite) || graph.reaches(id,topic.getId()))
                throw new ResponseStatusException(HttpStatus.CONFLICT);
            if(dependencies.existsByTopic_IdAndPrerequisiteTopic_Id(topic.getId(),id))
                throw new ResponseStatusException(HttpStatus.CONFLICT);
            dependencies.saveAndFlush(new TopicDependency(topic,prerequisite));
        }
    }
    private Summary summary(Topic t) {
        return new Summary(t.getId().toString(),t.getSubjectClass().getId().toString(),t.getTopicName(),t.getDescription(),
                t.getLectureUrl(),t.getNotesUrl(),t.getCreatedAt(),t.getUpdatedAt());
    }
    private Detail detail(Topic t) { return new Detail(summary(t),edges(t.getId())); }
    private List<Dependency> edges(Long id) {
        return dependencies.findByTopic_IdOrderByIdAsc(id).stream().map(d->new Dependency(d.getId().toString(),
                d.getTopic().getId().toString(),d.getPrerequisiteTopic().getId().toString(),d.getPrerequisiteTopic().getTopicName())).toList();
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Graph graph(@NotNull @Positive Long id) {
        if(!topics.existsById(id)) throw CurriculumSupport.missing();
        var nodes=graph.nodes(id);
        if(nodes.size()>1000) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);
        var edges=graph.edges(nodes.stream().map(n->Long.valueOf(n.id())).toList());
        if(edges.size()>10000) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);
        Map<String,Integer> indegree=new HashMap<>();Map<String,List<String>> next=new HashMap<>();
        nodes.forEach(n->{indegree.put(n.id(),0);next.put(n.id(),new ArrayList<>());});
        for(var e:edges) {
            if(!next.containsKey(e.source())||!indegree.containsKey(e.target())) throw new ResponseStatusException(HttpStatus.CONFLICT);
            next.get(e.source()).add(e.target());indegree.merge(e.target(),1,Integer::sum);
        }
        var ready=new PriorityQueue<String>(Comparator.comparingLong(Long::parseLong));
        indegree.forEach((key,value)->{if(value==0) ready.add(key);});
        List<String> order=new ArrayList<>();
        while(!ready.isEmpty()) {
            String node=ready.remove();order.add(node);
            for(String target:next.get(node)) if(indegree.merge(target,-1,Integer::sum)==0) ready.add(target);
        }
        if(order.size()!=nodes.size()) throw new ResponseStatusException(HttpStatus.CONFLICT);
        return new Graph(id.toString(),nodes,edges,List.copyOf(order));
    }
}
