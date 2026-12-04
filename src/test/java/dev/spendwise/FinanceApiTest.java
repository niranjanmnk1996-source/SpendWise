package dev.spendwise;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.*;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.*;

@SpringBootTest(
    properties = {
      "spring.datasource.url=jdbc:h2:mem:sw;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
      "spring.datasource.username=sa",
      "spring.datasource.password="
    })
@AutoConfigureMockMvc
class FinanceApiTest {
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;

  class Browser {
    MockHttpSession session = new MockHttpSession();
    String csrf;

    void token() throws Exception {
      var result =
          mvc.perform(get("/api/session").session(session)).andExpect(status().isOk()).andReturn();
      csrf = json.readTree(result.getResponse().getContentAsString()).get("csrf").asText();
    }

    void login(String email) throws Exception {
      token();
      send(
          "POST",
          "register",
          json.writeValueAsString(
              java.util.Map.of("email", email, "name", "Student", "password", "practice-only-456")),
          201);
      mvc.perform(
              post("/api/login")
                  .session(session)
                  .param("email", email)
                  .param("password", "practice-only-456")
                  .header("X-CSRF-TOKEN", csrf))
          .andExpect(status().isNoContent());
      token();
    }

    void send(String method, String path, String body, int expected) throws Exception {
      mvc.perform(
              request(org.springframework.http.HttpMethod.valueOf(method), "/api/" + path)
                  .session(session)
                  .header("X-CSRF-TOKEN", csrf)
                  .contentType(MediaType.APPLICATION_JSON)
                  .content(body))
          .andExpect(status().is(expected));
    }

    JsonNode overview() throws Exception {
      var response =
          mvc.perform(get("/api/overview").session(session))
              .andExpect(status().isOk())
              .andReturn()
              .getResponse();
      return json.readTree(response.getContentAsByteArray());
    }
  }

  @Test
  void protectsSessionsAndSeparatesAccounts() throws Exception {
    mvc.perform(get("/api/overview")).andExpect(status().isUnauthorized());
    mvc.perform(post("/api/register").contentType(MediaType.APPLICATION_JSON).content("{}"))
        .andExpect(status().isForbidden());
    var alice = new Browser();
    alice.login("alice@example.test");
    var bob = new Browser();
    bob.login("bob@example.test");
    assertTrue(alice.overview().get("entries").isEmpty());
    alice.send("POST", "demo", "", 200);
    alice.send("POST", "demo", "", 409);
    var first = alice.overview().get("entries").get(0);
    var key = "entries/" + first.get("id").asLong();
    String edit =
        """
        {"kind":"expense","amount":12.34,"category":"Food","title":"Tea","booked":"2025-01-01"}
        """;
    bob.send("PUT", key, edit, 404);
    bob.send("DELETE", key, "", 404);
    assertTrue(bob.overview().get("entries").isEmpty());
    alice.send("PUT", key, edit, 200);
    alice.send("POST", "entries", edit.replace("12.34", "-1"), 400);
    alice.send("POST", "entries", edit, 201);
    alice.send("DELETE", key, "", 200);
    alice.send("POST", "logout", "", 204);
    mvc.perform(get("/api/overview")).andExpect(status().isUnauthorized());
  }

  @Test
  void budgetsGoalsAndSplits() throws Exception {
    var b = new Browser();
    b.login("budget@example.test");
    var stranger = new Browser();
    stranger.login("stranger@example.test");
    String budget =
        """
        {"month":"2026-06","category":"Overall","amount":100}
        """;
    b.send("PUT", "budgets", budget, 200);
    b.send("PUT", "budgets", budget.replace("100", "90"), 200);
    assertEquals(90, b.overview().get("budgets").get(0).get("amount").intValue());
    b.send("PUT", "allowance", "{\"amount\":1000,\"payday\":31}", 200);
    b.send("POST", "goals", "{\"title\":\"Books\",\"target\":99}", 201);
    String goal = "goals/" + b.overview().get("goals").get(0).get("id").asLong() + "/deposits";
    stranger.send("POST", goal, "{\"amount\":5}", 409);
    b.send("POST", goal, "{\"amount\":99}", 200);
    b.send("POST", goal, "{\"amount\":1}", 409);
    b.send(
        "POST",
        "bills",
        "{\"title\":\"Lunch\",\"amount\":100,\"friends\":[\"A\",\"B\",\"C\"]}",
        201);
    var shares = b.overview().get("shares");
    assertEquals(3, shares.size());
    assertEquals("33.34", shares.get(0).get("amount").asText());
    assertEquals("33.33", shares.get(2).get("amount").asText());
    String path = "shares/" + shares.get(0).get("id").asLong();
    stranger.send("PUT", path, "{\"settled\":true}", 404);
    b.send("PUT", path, "{\"settled\":true}", 200);
    assertTrue(b.overview().get("shares").get(0).get("settled").asBoolean());
  }
}
