-- Run after V1 in a disposable PostgreSQL database. Fixtures roll back.
BEGIN ISOLATION LEVEL SERIALIZABLE;
DO $$
DECLARE teacher bigint; batch bigint; other_batch bigint; semester bigint; other_semester bigint;
        subject bigint; other_subject bigint; cls bigint; other_cls bigint;
        a bigint; b bigint; c bigint; outside_topic bigint; n integer;
BEGIN
    INSERT INTO learning.teachers(teacher_code,teacher_name,email,password_hash)
    VALUES ('schema-test','Schema Test','schema-test@example.invalid', '$2b$12$' || repeat('A',53)) RETURNING teacher_id INTO teacher;
    INSERT INTO learning.batches(batch_name,teacher_id) VALUES ('Test',teacher) RETURNING batch_id INTO batch;
    INSERT INTO learning.batches(batch_name,teacher_id) VALUES ('Other',teacher) RETURNING batch_id INTO other_batch;
    INSERT INTO learning.batch_semesters(batch_id,semester_number) VALUES (batch,1) RETURNING semester_id INTO semester;
    INSERT INTO learning.batch_semesters(batch_id,semester_number) VALUES (other_batch,1) RETURNING semester_id INTO other_semester;
    INSERT INTO learning.subjects(subject_name,subject_code,semester_id) VALUES ('Subject','S',semester) RETURNING subject_id INTO subject;
    INSERT INTO learning.subjects(subject_name,subject_code,semester_id) VALUES ('Other','S',other_semester) RETURNING subject_id INTO other_subject;
    INSERT INTO learning.subject_classes(class_name,subject_id) VALUES ('Class',subject) RETURNING class_id INTO cls;
    INSERT INTO learning.subject_classes(class_name,subject_id) VALUES ('Other',other_subject) RETURNING class_id INTO other_cls;
    INSERT INTO learning.topics(topic_name,class_id) VALUES ('A',cls) RETURNING topic_id INTO a;
    INSERT INTO learning.topics(topic_name,class_id) VALUES ('B',cls) RETURNING topic_id INTO b;
    INSERT INTO learning.topics(topic_name,class_id) VALUES ('C',cls) RETURNING topic_id INTO c;
    INSERT INTO learning.topics(topic_name,class_id) VALUES ('Outside',other_cls) RETURNING topic_id INTO outside_topic;
    INSERT INTO learning.topic_dependencies(topic_id,prerequisite_topic_id) VALUES (b,a),(c,b),(c,a);
    BEGIN
        INSERT INTO learning.topic_dependencies(topic_id,prerequisite_topic_id) VALUES (a,c);
        RAISE EXCEPTION 'FAIL: cycle accepted';
    EXCEPTION WHEN check_violation THEN NULL; END;
    BEGIN
        INSERT INTO learning.topic_dependencies(topic_id,prerequisite_topic_id) VALUES (a,a);
        RAISE EXCEPTION 'FAIL: self dependency accepted';
    EXCEPTION WHEN check_violation THEN NULL; END;
    BEGIN
        INSERT INTO learning.topic_dependencies(topic_id,prerequisite_topic_id) VALUES (a,outside_topic);
        RAISE EXCEPTION 'FAIL: cross-batch dependency accepted';
    EXCEPTION WHEN check_violation THEN NULL; END;
    BEGIN
        INSERT INTO learning.topic_dependencies(topic_id,prerequisite_topic_id) VALUES (b,a);
        RAISE EXCEPTION 'FAIL: duplicate edge accepted';
    EXCEPTION WHEN unique_violation THEN NULL; END;
    BEGIN
        UPDATE learning.topics SET class_id = other_cls WHERE topic_id = a;
        RAISE EXCEPTION 'FAIL: topic moved to another curriculum';
    EXCEPTION WHEN check_violation THEN NULL; END;
    BEGIN
        DELETE FROM learning.teachers WHERE teacher_id = teacher;
        RAISE EXCEPTION 'FAIL: teacher with batches deleted';
    EXCEPTION WHEN foreign_key_violation THEN NULL; END;
    DELETE FROM learning.topics WHERE topic_id = b;
    SELECT count(*) INTO n FROM learning.topic_dependencies WHERE topic_id = c;
    IF n <> 1 THEN RAISE EXCEPTION 'FAIL: edge cleanup removed wrong edges'; END IF;
    DELETE FROM learning.batches WHERE batch_id = batch;
    IF EXISTS (SELECT 1 FROM learning.topics WHERE topic_id IN (a,b,c)) THEN
        RAISE EXCEPTION 'FAIL: subtree cascade';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM learning.topics WHERE topic_id = outside_topic) THEN
        RAISE EXCEPTION 'FAIL: other batch affected';
    END IF;
    RAISE NOTICE 'Schema checks passed; fixtures will roll back';
END;
$$;
ROLLBACK;
