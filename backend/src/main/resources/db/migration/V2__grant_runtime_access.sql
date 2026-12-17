-- Role is provisioned by the environment, not by portable application migrations.
-- runtimeRole is a trusted deployment setting, distinct from a pooler login username.
GRANT USAGE ON SCHEMA learning TO "${runtimeRole}";
GRANT SELECT ON learning.teachers TO "${runtimeRole}";
GRANT SELECT, INSERT, UPDATE, DELETE ON learning.batches, learning.batch_semesters,
    learning.subjects, learning.subject_classes, learning.topics, learning.topic_dependencies
    TO "${runtimeRole}";
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA learning TO "${runtimeRole}";
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA learning TO "${runtimeRole}";
