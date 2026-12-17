package com.college.learning.validation;

import jakarta.validation.*;
import java.lang.annotation.*;
import java.net.URI;

@Target({ElementType.FIELD,ElementType.PARAMETER,ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy=HttpResourceUrl.Validator.class)
public @interface HttpResourceUrl {
    String message() default "must be an absolute HTTP(S) URL without credentials";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
    class Validator implements ConstraintValidator<HttpResourceUrl,String> {
        public boolean isValid(String value,ConstraintValidatorContext context) {
            if(value==null) return true;
            try {
                var uri=new URI(value);
                return ("https".equals(uri.getScheme())||"http".equals(uri.getScheme()))
                        && uri.getHost()!=null && uri.getUserInfo()==null
                        && (uri.getPort()==-1 || uri.getPort()>0 && uri.getPort()<=65535);
            } catch(Exception invalid) { return false; }
        }
    }
}
