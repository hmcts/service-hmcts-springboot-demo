package uk.gov.hmcts.marketplace.filters;

import jakarta.annotation.Nonnull;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.AllArgsConstructor;
import lombok.SneakyThrows;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.net.URI;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
@Slf4j
@AllArgsConstructor
public class TracingFilter extends OncePerRequestFilter {

    private final UUIDService uuidService;

    @SneakyThrows
    @Override
    protected boolean shouldNotFilter(@Nonnull final HttpServletRequest request) {
        final String path = new URI(request.getRequestURI()).getPath();
        return "/".equals(path) || path.startsWith("/actuator");
    }

    @Override
    protected boolean shouldNotFilterErrorDispatch() {
        return false;
    }

    @Override
    protected void doFilterInternal(@Nonnull final HttpServletRequest request,
                                    @Nonnull final HttpServletResponse response,
                                    @Nonnull final FilterChain filterChain) throws ServletException, IOException {
        try {
            final String correlationId = resolveCorrelationId(request);
            request.setAttribute(CorrelationId.HEADER, correlationId);
            MDC.put(CorrelationId.HEADER, correlationId);
            response.setHeader(CorrelationId.HEADER, correlationId);
            filterChain.doFilter(request, response);
        } finally {
            MDC.remove(CorrelationId.HEADER);
        }
    }

    private String resolveCorrelationId(final HttpServletRequest request) {
        final Object alreadyResolved = request.getAttribute(CorrelationId.HEADER);
        String correlationId = alreadyResolved instanceof String resolved
                ? resolved
                : request.getHeader(CorrelationId.HEADER);
        if (!CorrelationId.isValid(correlationId)) {
            correlationId = uuidService.randomString();
            log.info("No usable X-Correlation-Id header. Generated correlationId:{}", correlationId);
        }
        return correlationId;
    }
}
