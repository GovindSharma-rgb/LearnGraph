package com.college.learning.service;

import java.sql.SQLException;
import java.util.function.Supplier;
import java.util.concurrent.locks.LockSupport;
import org.springframework.stereotype.Component;
import org.springframework.transaction.*;
import org.springframework.transaction.support.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

/** Retry the entire unit of work only after the failed transaction has rolled back. */
@Component
public class SerializableTransactions {
    private final TransactionTemplate transaction;
    public SerializableTransactions(PlatformTransactionManager manager) {
        transaction=new TransactionTemplate(manager);
        transaction.setIsolationLevel(TransactionDefinition.ISOLATION_SERIALIZABLE);
        transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        transaction.setTimeout(15);
    }
    public <T> T execute(Supplier<T> work) {
        // Do not silently commit a nested operation independently from its caller.
        if(TransactionSynchronizationManager.isActualTransactionActive())
            throw new IllegalStateException("Serializable operations must be called outside an existing transaction");
        for(int attempt=0;attempt<3;attempt++) {
            try { return transaction.execute(status->work.get()); }
            catch(RuntimeException failure) {
                if(!retryable(failure)) throw failure;
                if(attempt==2) throw new ResponseStatusException(HttpStatus.CONFLICT,"Concurrent update; retry request");
                LockSupport.parkNanos((10L << attempt)*1_000_000L);
                if(Thread.currentThread().isInterrupted()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
            }
        }
        throw new IllegalStateException("Unreachable");
    }
    private boolean retryable(Throwable failure) {
        for(Throwable cause=failure;cause!=null;cause=cause.getCause()) {
            if(cause instanceof SQLException sql) {
                for(SQLException current=sql;current!=null;current=current.getNextException())
                    if("40001".equals(current.getSQLState())||"40P01".equals(current.getSQLState())) return true;
            }
        }
        return false;
    }
}
