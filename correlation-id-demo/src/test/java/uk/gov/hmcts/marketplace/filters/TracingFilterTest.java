package uk.gov.hmcts.marketplace.filters;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.slf4j.MDC;

import java.io.IOException;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static uk.gov.hmcts.marketplace.filters.CorrelationId.HEADER;

@ExtendWith(MockitoExtension.class)
class TracingFilterTest {

    private static final String VALID_NON_UUID_ID = "abc.123_XYZ-7.abc.123_XYZ-7.abc1";
    private static final String TOO_SHORT_ID = "abc.123_XYZ-7.abc.123_XYZ-7.abc";
    private static final String GENERATED_CORRELATION_ID = "11111111-2222-3333-4444-555555555555";

    @Mock HttpServletRequest request;
    @Mock HttpServletResponse response;
    @Mock FilterChain filterChain;
    @Mock UUIDService uuidService;

    @InjectMocks
    TracingFilter tracingFilter;

    @AfterEach
    void tearDown() {
        MDC.clear();
    }

    @Test
    void filter_should_skip_root_and_actuator_paths() {
        when(request.getRequestURI()).thenReturn("/");
        assertThat(tracingFilter.shouldNotFilter(request)).isTrue();

        when(request.getRequestURI()).thenReturn("/actuator/health");
        assertThat(tracingFilter.shouldNotFilter(request)).isTrue();
    }

    @Test
    void filter_should_apply_to_all_other_paths() {
        when(request.getRequestURI()).thenReturn("/api/something");
        assertThat(tracingFilter.shouldNotFilter(request)).isFalse();
    }

    @Test
    void filter_should_apply_to_error_dispatches_so_error_responses_carry_the_id() {
        assertThat(tracingFilter.shouldNotFilterErrorDispatch()).isFalse();
    }

    @Test
    void request_with_valid_correlation_id_header_should_use_it_in_mdc_and_response() throws ServletException, IOException {
        assertResolvesTo(VALID_NON_UUID_ID, VALID_NON_UUID_ID);
    }

    @Test
    void request_with_a_uuid_correlation_id_header_should_use_it_unchanged() throws ServletException, IOException {
        assertResolvesTo("3f2b8c1e-7d4a-4e9b-9c61-2a5d0f8e4b17", "3f2b8c1e-7d4a-4e9b-9c61-2a5d0f8e4b17");
    }

    @Test
    void request_with_a_thirty_two_character_correlation_id_header_should_use_it_unchanged() throws ServletException, IOException {
        assertResolvesTo("a".repeat(32), "a".repeat(32));
    }

    @Test
    void request_without_correlation_id_header_should_generate_one() throws ServletException, IOException {
        expectGeneratedId();
        assertResolvesTo(null, GENERATED_CORRELATION_ID);
    }

    @Test
    void request_with_blank_correlation_id_header_should_generate_one() throws ServletException, IOException {
        expectGeneratedId();
        assertResolvesTo(" ".repeat(40), GENERATED_CORRELATION_ID);
    }

    @Test
    void request_with_empty_correlation_id_header_should_generate_one() throws ServletException, IOException {
        expectGeneratedId();
        assertResolvesTo("", GENERATED_CORRELATION_ID);
    }

    @Test
    void request_with_a_too_short_correlation_id_header_should_generate_one() throws ServletException, IOException {
        expectGeneratedId();
        assertResolvesTo(TOO_SHORT_ID, GENERATED_CORRELATION_ID);
    }

    @Test
    void request_with_an_over_long_correlation_id_header_should_generate_one() throws ServletException, IOException {
        expectGeneratedId();
        assertResolvesTo("a".repeat(65), GENERATED_CORRELATION_ID);
    }

    @Test
    void request_with_illegal_characters_in_the_correlation_id_header_should_generate_one() throws ServletException, IOException {
        expectGeneratedId();
        assertResolvesTo("not valid!.abc.123_XYZ-7.abc.123", GENERATED_CORRELATION_ID);
    }

    @Test
    void generated_correlation_id_should_be_generated_only_once_per_request() throws ServletException, IOException {
        expectGeneratedId();
        when(request.getHeader(HEADER)).thenReturn(null);
        final AtomicReference<String> seenInChain = recordMdcDuringChain();

        tracingFilter.doFilterInternal(request, response, filterChain);

        verify(uuidService).randomString();
        verify(response).setHeader(HEADER, seenInChain.get());
    }

    @Test
    void error_dispatch_should_reuse_the_id_resolved_on_the_first_dispatch() throws ServletException, IOException {
        when(request.getAttribute(HEADER)).thenReturn(VALID_NON_UUID_ID);
        final AtomicReference<String> seenInChain = recordMdcDuringChain();

        tracingFilter.doFilterInternal(request, response, filterChain);

        assertThat(seenInChain.get()).isEqualTo(VALID_NON_UUID_ID);
        verify(response).setHeader(HEADER, VALID_NON_UUID_ID);
    }

    @Test
    void resolved_correlation_id_should_be_kept_on_the_request_for_later_dispatches() throws ServletException, IOException {
        when(request.getHeader(HEADER)).thenReturn(VALID_NON_UUID_ID);

        tracingFilter.doFilterInternal(request, response, filterChain);

        verify(request).setAttribute(HEADER, VALID_NON_UUID_ID);
    }

    @Test
    void completed_request_should_leave_no_correlation_id_in_mdc() throws ServletException, IOException {
        when(request.getHeader(HEADER)).thenReturn(VALID_NON_UUID_ID);

        tracingFilter.doFilterInternal(request, response, filterChain);

        assertThat(MDC.get(HEADER)).isNull();
    }

    @Test
    void failed_request_should_leave_no_correlation_id_in_mdc() throws ServletException, IOException {
        when(request.getHeader(HEADER)).thenReturn(VALID_NON_UUID_ID);
        doThrow(new ServletException("downstream failure")).when(filterChain).doFilter(request, response);

        assertThatThrownBy(() -> tracingFilter.doFilterInternal(request, response, filterChain))
                .isInstanceOf(ServletException.class)
                .hasMessage("downstream failure");

        assertThat(MDC.get(HEADER)).isNull();
    }

    private void expectGeneratedId() {
        when(uuidService.randomString()).thenReturn(GENERATED_CORRELATION_ID);
    }

    private void assertResolvesTo(final String inboundHeader, final String expected)
            throws ServletException, IOException {
        when(request.getHeader(HEADER)).thenReturn(inboundHeader);
        final AtomicReference<String> seenInChain = recordMdcDuringChain();

        tracingFilter.doFilterInternal(request, response, filterChain);

        assertThat(seenInChain.get()).isEqualTo(expected);
        verify(response).setHeader(HEADER, expected);
    }

    private AtomicReference<String> recordMdcDuringChain() throws ServletException, IOException {
        final AtomicReference<String> seen = new AtomicReference<>();
        doAnswer(invocation -> {
            seen.set(MDC.get(HEADER));
            return null;
        }).when(filterChain).doFilter(request, response);
        return seen;
    }
}
