-- Apply once using Flyway (phase 3) or a migration identity in a transaction.
CREATE SCHEMA learning;
REVOKE ALL ON SCHEMA learning FROM PUBLIC;

CREATE TABLE learning.teachers (
    teacher_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    teacher_code varchar(64) NOT NULL CHECK (btrim(teacher_code) <> ''),
    teacher_name varchar(160) NOT NULL CHECK (btrim(teacher_name) <> ''),
    email varchar(254) NOT NULL CHECK (email = btrim(email) AND position('@' in email) > 1),
    password_hash varchar(60) NOT NULL CHECK (password_hash ~ '^\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$'),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE learning.batches (
    batch_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    batch_name varchar(120) NOT NULL CHECK (btrim(batch_name) <> ''),
    teacher_id bigint NOT NULL REFERENCES learning.teachers(teacher_id) ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE learning.batch_semesters (
    semester_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    batch_id bigint NOT NULL REFERENCES learning.batches(batch_id) ON DELETE CASCADE,
    semester_number smallint NOT NULL CHECK (semester_number > 0),
    UNIQUE (batch_id, semester_number),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE learning.subjects (
    subject_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subject_name varchar(160) NOT NULL CHECK (btrim(subject_name) <> ''),
    subject_code varchar(40) NOT NULL CHECK (btrim(subject_code) <> ''),
    semester_id bigint NOT NULL REFERENCES learning.batch_semesters(semester_id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE learning.subject_classes (
    class_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    class_name varchar(160) NOT NULL CHECK (btrim(class_name) <> ''),
    subject_id bigint NOT NULL REFERENCES learning.subjects(subject_id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE learning.topics (
    topic_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    topic_name varchar(200) NOT NULL CHECK (btrim(topic_name) <> ''),
    description text NOT NULL DEFAULT '' CHECK (length(description) <= 20000),
    lecture_url varchar(2048) CHECK (lecture_url ~ '^https?://[^[:space:]]+$'),
    notes_url varchar(2048) CHECK (notes_url ~ '^https?://[^[:space:]]+$'),
    class_id bigint NOT NULL REFERENCES learning.subject_classes(class_id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE learning.topic_dependencies (
    dependency_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    topic_id bigint NOT NULL REFERENCES learning.topics(topic_id) ON DELETE CASCADE,
    prerequisite_topic_id bigint NOT NULL REFERENCES learning.topics(topic_id) ON DELETE CASCADE,
    CHECK (topic_id <> prerequisite_topic_id),
    UNIQUE (topic_id, prerequisite_topic_id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_teacher_code ON learning.teachers (lower(btrim(teacher_code)));
CREATE UNIQUE INDEX uq_teacher_email ON learning.teachers (lower(email));
CREATE UNIQUE INDEX uq_batch_name ON learning.batches (teacher_id, lower(btrim(batch_name)));
CREATE UNIQUE INDEX uq_subject_code ON learning.subjects (semester_id, lower(btrim(subject_code)));
CREATE UNIQUE INDEX uq_class_name ON learning.subject_classes (subject_id, lower(btrim(class_name)));
CREATE UNIQUE INDEX uq_topic_name ON learning.topics (class_id, lower(btrim(topic_name)));
CREATE INDEX ix_dependency_prerequisite ON learning.topic_dependencies (prerequisite_topic_id);

-- Leading columns of composite indexes also index all remaining foreign keys.
CREATE FUNCTION learning.touch_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, learning AS $$
BEGIN
    NEW.updated_at := clock_timestamp();
    NEW.created_at := OLD.created_at;
    RETURN NEW;
END;
$$;
-- Ownership and curriculum ancestry cannot silently change via generic updates.
-- A future move workflow must explicitly validate every affected dependency.
CREATE FUNCTION learning.prevent_reparent() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, learning AS $$
BEGIN
    IF (to_jsonb(NEW) -> TG_ARGV[0]) IS DISTINCT FROM (to_jsonb(OLD) -> TG_ARGV[0]) THEN
        RAISE EXCEPTION 'Parent/ownership changes are not supported' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER touch_timestamp BEFORE UPDATE ON learning.teachers FOR EACH ROW EXECUTE FUNCTION learning.touch_updated_at();
CREATE TRIGGER immutable_identity BEFORE UPDATE ON learning.teachers FOR EACH ROW EXECUTE FUNCTION learning.prevent_reparent('teacher_id');
CREATE TRIGGER touch_timestamp BEFORE UPDATE ON learning.batches FOR EACH ROW EXECUTE FUNCTION learning.touch_updated_at();
CREATE TRIGGER immutable_identity BEFORE UPDATE ON learning.batches FOR EACH ROW EXECUTE FUNCTION learning.prevent_reparent('batch_id');
CREATE TRIGGER touch_timestamp BEFORE UPDATE ON learning.batch_semesters FOR EACH ROW EXECUTE FUNCTION learning.touch_updated_at();
CREATE TRIGGER immutable_identity BEFORE UPDATE ON learning.batch_semesters FOR EACH ROW EXECUTE FUNCTION learning.prevent_reparent('semester_id');
CREATE TRIGGER touch_timestamp BEFORE UPDATE ON learning.subjects FOR EACH ROW EXECUTE FUNCTION learning.touch_updated_at();
CREATE TRIGGER immutable_identity BEFORE UPDATE ON learning.subjects FOR EACH ROW EXECUTE FUNCTION learning.prevent_reparent('subject_id');
CREATE TRIGGER touch_timestamp BEFORE UPDATE ON learning.subject_classes FOR EACH ROW EXECUTE FUNCTION learning.touch_updated_at();
CREATE TRIGGER immutable_identity BEFORE UPDATE ON learning.subject_classes FOR EACH ROW EXECUTE FUNCTION learning.prevent_reparent('class_id');
CREATE TRIGGER touch_timestamp BEFORE UPDATE ON learning.topics FOR EACH ROW EXECUTE FUNCTION learning.touch_updated_at();
CREATE TRIGGER immutable_identity BEFORE UPDATE ON learning.topics FOR EACH ROW EXECUTE FUNCTION learning.prevent_reparent('topic_id');
CREATE TRIGGER touch_timestamp BEFORE UPDATE ON learning.topic_dependencies FOR EACH ROW EXECUTE FUNCTION learning.touch_updated_at();
CREATE TRIGGER immutable_identity BEFORE UPDATE ON learning.topic_dependencies FOR EACH ROW EXECUTE FUNCTION learning.prevent_reparent('dependency_id');
CREATE TRIGGER immutable_parent BEFORE UPDATE ON learning.batches FOR EACH ROW EXECUTE FUNCTION learning.prevent_reparent('teacher_id');
CREATE TRIGGER immutable_parent BEFORE UPDATE ON learning.batch_semesters FOR EACH ROW EXECUTE FUNCTION learning.prevent_reparent('batch_id');
CREATE TRIGGER immutable_parent BEFORE UPDATE ON learning.subjects FOR EACH ROW EXECUTE FUNCTION learning.prevent_reparent('semester_id');
CREATE TRIGGER immutable_parent BEFORE UPDATE ON learning.subject_classes FOR EACH ROW EXECUTE FUNCTION learning.prevent_reparent('subject_id');
CREATE TRIGGER immutable_parent BEFORE UPDATE ON learning.topics FOR EACH ROW EXECUTE FUNCTION learning.prevent_reparent('class_id');

CREATE FUNCTION learning.validate_dependency() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, learning AS $$
DECLARE target_batch bigint; prerequisite_batch bigint;
BEGIN
    -- SERIALIZABLE predicate locks prevent concurrent reciprocal-edge write skew.
    -- The backend must retry the entire transaction on SQLSTATE 40001.
    IF current_setting('transaction_isolation') <> 'serializable' THEN
        RAISE EXCEPTION 'Dependency writes require a SERIALIZABLE transaction' USING ERRCODE = '25000';
    END IF;
    SELECT s.batch_id INTO target_batch
    FROM learning.topics t JOIN learning.subject_classes c USING (class_id)
    JOIN learning.subjects u USING (subject_id) JOIN learning.batch_semesters s USING (semester_id)
    WHERE t.topic_id = NEW.topic_id;
    SELECT s.batch_id INTO prerequisite_batch
    FROM learning.topics t JOIN learning.subject_classes c USING (class_id)
    JOIN learning.subjects u USING (subject_id) JOIN learning.batch_semesters s USING (semester_id)
    WHERE t.topic_id = NEW.prerequisite_topic_id;
    IF target_batch IS NULL OR prerequisite_batch IS NULL THEN
        RAISE EXCEPTION 'Both topics must exist' USING ERRCODE = '23503';
    END IF;
    IF target_batch <> prerequisite_batch THEN
        RAISE EXCEPTION 'Prerequisites must belong to the same batch' USING ERRCODE = '23514';
    END IF;
    IF NEW.topic_id = NEW.prerequisite_topic_id THEN
        RAISE EXCEPTION 'A topic cannot depend on itself' USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
        WITH RECURSIVE ancestors(id) AS (
            SELECT NEW.prerequisite_topic_id
            UNION
            SELECT d.prerequisite_topic_id FROM learning.topic_dependencies d
            JOIN ancestors a ON d.topic_id = a.id
            WHERE d.dependency_id <> NEW.dependency_id
        ) SELECT 1 FROM ancestors WHERE id = NEW.topic_id
    ) THEN
        RAISE EXCEPTION 'Dependency would create a cycle' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER dependency_integrity BEFORE INSERT OR UPDATE ON learning.topic_dependencies
FOR EACH ROW EXECUTE FUNCTION learning.validate_dependency();

-- Keep this private schema out of Supabase's exposed schemas.
-- No browser Supabase client, anonymous DB grants, or service-role keys are needed.
REVOKE ALL ON ALL TABLES IN SCHEMA learning FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA learning FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA learning FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA learning REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
