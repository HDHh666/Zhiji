package cn.zhiji;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

record Problem(String message) {}

class ApiException extends RuntimeException {
    final HttpStatus status;

    ApiException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    static void require(boolean test, String message) {
        if (!test) throw new ApiException(HttpStatus.BAD_REQUEST, message);
    }
}

@RestControllerAdvice
class ApiErrors {
    private static final Logger log = LoggerFactory.getLogger(ApiErrors.class);

    @ExceptionHandler(ApiException.class)
    ResponseEntity<Problem> problem(ApiException ex) {
        return ResponseEntity.status(ex.status).body(new Problem(ex.getMessage()));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<Problem> malformed() {
        return ResponseEntity.badRequest().body(new Problem("请求格式不正确，请确认字段和值的类型。"));
    }

    @ExceptionHandler(DataAccessException.class)
    ResponseEntity<Problem> database(DataAccessException ex) {
        // Database exception messages can contain personal notes or connection details.
        log.error("Database operation failed ({})", ex.getMostSpecificCause().getClass().getSimpleName());
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
            .body(new Problem("数据读写失败，请保留输入并稍后重试。"));
    }
}
