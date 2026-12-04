package dev.spendwise;

import static org.springframework.http.HttpStatus.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.Principal;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class AccountApi {
  private final JdbcTemplate db;
  private final PasswordEncoder encoder;

  AccountApi(JdbcTemplate db, PasswordEncoder encoder) {
    this.db = db;
    this.encoder = encoder;
  }

  record Registration(
      @NotBlank @Size(max = 60) String name,
      @NotBlank @Email @Size(max = 160) String email,
      @NotBlank @Size(min = 10, max = 72) String password) {}

  @GetMapping("/session")
  Map<String, Object> session(CsrfToken token, Principal user) {
    Map<String, Object> data = new HashMap<>();
    data.put("csrf", token.getToken());
    data.put(
        "name",
        user == null
            ? null
            : db.queryForObject(
                "SELECT display_name FROM accounts WHERE email=?", String.class, user.getName()));
    return data;
  }

  @PostMapping("/register")
  @ResponseStatus(CREATED)
  void register(@Valid @RequestBody Registration r) {
    if (r.password().getBytes(StandardCharsets.UTF_8).length > 72)
      throw new ResponseStatusException(BAD_REQUEST, "Password exceeds 72 UTF-8 bytes");
    db.update(
        "INSERT INTO accounts(email,display_name,password_hash) VALUES(?,?,?)",
        r.email().strip().toLowerCase(Locale.ROOT),
        r.name().strip(),
        encoder.encode(r.password()));
  }
}
