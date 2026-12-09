package uk.gov.hmcts.marketplace.integration;

import jakarta.annotation.Resource;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static uk.gov.hmcts.marketplace.filters.CorrelationId.HEADER;
import static uk.gov.hmcts.marketplace.filters.CorrelationId.isValid;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
class TracingIntegrationTest {

    private static final String TEST_CORRELATION_ID = "12345678-1234-1234-1234-123456789012";
    private static final String VALID_NON_UUID_ID = "abc.123_XYZ-7.abc.123_XYZ-7.abc1";
    private static final String TOO_SHORT_ID = "abc.123_XYZ-7.abc.123_XYZ-7.abc";

    @Resource
    private MockMvc mockMvc;

    @Test
    void request_with_correlation_id_header_should_echo_it_in_response() throws Exception {
        assertThat(correlationIdReturnedFor(TEST_CORRELATION_ID)).isEqualTo(TEST_CORRELATION_ID);
    }

    @Test
    void request_with_a_correlation_id_that_is_not_a_uuid_should_be_accepted_unchanged() throws Exception {
        assertThat(correlationIdReturnedFor(VALID_NON_UUID_ID)).isEqualTo(VALID_NON_UUID_ID);
    }

    @Test
    void request_without_correlation_id_header_should_generate_one_in_response() throws Exception {
        assertThat(isValid(correlationIdReturnedFor(null))).isTrue();
    }

    @Test
    void request_with_blank_correlation_id_header_should_get_a_generated_one() throws Exception {
        final String blank = " ".repeat(40);
        final String returned = correlationIdReturnedFor(blank);

        assertThat(returned).isNotEqualTo(blank);
        assertThat(isValid(returned)).isTrue();
    }

    @Test
    void request_with_a_too_short_correlation_id_header_should_get_a_generated_one() throws Exception {
        final String returned = correlationIdReturnedFor(TOO_SHORT_ID);

        assertThat(returned).isNotEqualTo(TOO_SHORT_ID);
        assertThat(isValid(returned)).isTrue();
    }

    @Test
    void request_with_an_over_long_correlation_id_header_should_get_a_generated_one() throws Exception {
        final String tooLong = "a".repeat(65);
        final String returned = correlationIdReturnedFor(tooLong);

        assertThat(returned).isNotEqualTo(tooLong);
        assertThat(isValid(returned)).isTrue();
    }

    @Test
    void request_with_illegal_characters_in_the_correlation_id_header_should_get_a_generated_one() throws Exception {
        final String illegal = "not valid!.abc.123_XYZ-7.abc.123";
        final String returned = correlationIdReturnedFor(illegal);

        assertThat(returned).isNotEqualTo(illegal);
        assertThat(isValid(returned)).isTrue();
    }

    @Test
    void bad_request_response_should_carry_the_correlation_id() throws Exception {
        final MvcResult result = mockMvc.perform(get("/ping/not-a-number")
                        .header(HEADER, TEST_CORRELATION_ID))
                .andExpect(status().isBadRequest())
                .andReturn();

        assertThat(result.getResponse().getHeader(HEADER)).isEqualTo(TEST_CORRELATION_ID);
    }

    @Test
    void not_found_response_should_carry_the_correlation_id() throws Exception {
        final MvcResult result = mockMvc.perform(get("/no-such-endpoint")
                        .header(HEADER, TEST_CORRELATION_ID))
                .andExpect(status().isNotFound())
                .andReturn();

        assertThat(result.getResponse().getHeader(HEADER)).isEqualTo(TEST_CORRELATION_ID);
    }

    private String correlationIdReturnedFor(final String inboundHeader) throws Exception {
        final var request = get("/ping");
        if (inboundHeader != null) {
            request.header(HEADER, inboundHeader);
        }
        final MvcResult result = mockMvc.perform(request)
                .andExpect(status().isOk())
                .andReturn();
        return result.getResponse().getHeader(HEADER);
    }
}
