package dev.spendwise;

import static org.springframework.http.HttpStatus.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.security.Principal;
import java.sql.Statement;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class FinanceApi {
  private static final Set<String> EXPENSE =
      Set.of("Food", "Transport", "Study", "Shopping", "Leisure", "Rent", "Other");
  private static final Set<String> INCOME = Set.of("Allowance", "Work", "Gift", "Other");
  private final JdbcTemplate db;

  FinanceApi(JdbcTemplate db) {
    this.db = db;
  }

  record Entry(
      @NotBlank @Size(max = 100) String title,
      @NotNull String kind,
      @NotNull String category,
      @NotNull @Positive @Digits(integer = 10, fraction = 2) BigDecimal amount,
      @NotNull LocalDate booked) {}

  record Budget(
      @NotNull @Pattern(regexp = "[1-9][0-9]{3}-(0[1-9]|1[0-2])") String month,
      @NotNull String category,
      @NotNull @Positive @Digits(integer = 10, fraction = 2) BigDecimal amount) {}

  record Allowance(
      @Min(1) @Max(31) int payday,
      @NotNull @Positive @Digits(integer = 10, fraction = 2) BigDecimal amount) {}

  record Goal(
      @NotBlank @Size(max = 100) String title,
      @NotNull @Positive @Digits(integer = 10, fraction = 2) BigDecimal target) {}

  record Deposit(@NotNull @Positive @Digits(integer = 10, fraction = 2) BigDecimal amount) {}

  record Bill(
      @NotBlank @Size(max = 100) String title,
      @NotNull @Positive @Digits(integer = 10, fraction = 2) BigDecimal amount,
      @NotNull @Size(min = 2, max = 30) List<@NotBlank @Size(max = 60) String> friends) {}

  record Settlement(@NotNull Boolean settled) {}

  private long owner(Principal p) {
    return db.queryForObject("SELECT id FROM accounts WHERE email=?", Long.class, p.getName());
  }

  private static void found(int rows) {
    if (rows == 0) throw new ResponseStatusException(NOT_FOUND, "Record not found");
  }

  private static void check(boolean ok, String message) {
    if (!ok) throw new ResponseStatusException(BAD_REQUEST, message);
  }

  private void validateEntry(Entry e) {
    check(
        switch (e.kind()) {
          case "income" -> INCOME.contains(e.category());
          case "expense" -> EXPENSE.contains(e.category());
          default -> false;
        },
        "Choose a category for this transaction type.");
    check(
        e.booked().getYear() >= 1000
            && !e.booked().isAfter(LocalDate.now(ZoneId.of("Asia/Kolkata"))),
        "Choose today or an earlier date.");
  }

  @GetMapping("/overview")
  @Transactional(readOnly = true)
  Map<String, Object> overview(Principal p) {
    long id = owner(p);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put(
        "entries",
        db.queryForList(
            "SELECT id,title,kind,category,amount,booked FROM entries WHERE owner=? ORDER BY booked"
                + " DESC,id DESC",
            id));
    out.put(
        "budgets",
        db.queryForList(
            "SELECT period_key AS month_key,category,amount FROM budgets WHERE owner=? ORDER BY"
                + " period_key DESC,category",
            id));
    out.put(
        "allowance",
        db.queryForList("SELECT amount,payday FROM allowances WHERE owner=?", id).stream()
            .findFirst()
            .orElse(null));
    out.put(
        "goals",
        db.queryForList(
            "SELECT id,title,target,saved FROM goals WHERE owner=? ORDER BY id DESC", id));
    out.put(
        "bills",
        db.queryForList("SELECT id,title,amount FROM bills WHERE owner=? ORDER BY id DESC", id));
    out.put(
        "shares",
        db.queryForList(
            "SELECT s.id,s.bill_id,s.friend,s.amount,s.settled FROM shares s JOIN bills b ON"
                + " b.id=s.bill_id WHERE b.owner=? ORDER BY s.id",
            id));
    return out;
  }

  private void insert(long id, Entry e) {
    db.update(
        "INSERT INTO entries(owner,title,kind,category,amount,booked) VALUES(?,?,?,?,?,?)",
        id,
        e.title().strip(),
        e.kind(),
        e.category(),
        e.amount(),
        e.booked());
  }

  @PostMapping("/entries")
  @ResponseStatus(CREATED)
  void create(Principal p, @Valid @RequestBody Entry e) {
    validateEntry(e);
    insert(owner(p), e);
  }

  @PutMapping("/entries/{id}")
  void edit(Principal p, @PathVariable long id, @Valid @RequestBody Entry e) {
    validateEntry(e);
    found(
        db.update(
            "UPDATE entries SET title=?,kind=?,category=?,amount=?,booked=? WHERE owner=? AND id=?",
            e.title().strip(),
            e.kind(),
            e.category(),
            e.amount(),
            e.booked(),
            owner(p),
            id));
  }

  @DeleteMapping("/entries/{id}")
  void delete(Principal p, @PathVariable long id) {
    found(db.update("DELETE FROM entries WHERE owner=? AND id=?", owner(p), id));
  }

  @PutMapping("/budgets")
  void budget(Principal p, @Valid @RequestBody Budget b) {
    check(b.category().equals("Overall") || EXPENSE.contains(b.category()), "Unknown category");
    db.update(
        "INSERT INTO budgets(owner,period_key,category,amount) VALUES(?,?,?,?) ON DUPLICATE KEY"
            + " UPDATE amount=?",
        owner(p),
        b.month(),
        b.category(),
        b.amount(),
        b.amount());
  }

  @PutMapping("/allowance")
  void allowance(Principal p, @Valid @RequestBody Allowance a) {
    db.update(
        "INSERT INTO allowances(owner,amount,payday) VALUES(?,?,?) ON DUPLICATE KEY UPDATE"
            + " amount=?,payday=?",
        owner(p),
        a.amount(),
        a.payday(),
        a.amount(),
        a.payday());
  }

  @PostMapping("/goals")
  @ResponseStatus(CREATED)
  void goal(Principal p, @Valid @RequestBody Goal g) {
    db.update(
        "INSERT INTO goals(owner,title,target,saved) VALUES(?,?,?,0)",
        owner(p),
        g.title().strip(),
        g.target());
  }

  @PostMapping("/goals/{id}/deposits")
  void deposit(Principal p, @PathVariable long id, @Valid @RequestBody Deposit d) {
    int rows =
        db.update(
            "UPDATE goals SET saved=saved+? WHERE id=? AND owner=? AND saved+?<=target",
            d.amount(),
            id,
            owner(p),
            d.amount());
    if (rows == 0)
      throw new ResponseStatusException(
          CONFLICT, "Goal unavailable or contribution exceeds the remaining amount.");
  }

  @PostMapping("/bills")
  @Transactional
  @ResponseStatus(CREATED)
  void bill(Principal p, @Valid @RequestBody Bill b) {
    var names = b.friends().stream().map(String::strip).toList();
    check(
        names.stream().map(s -> s.toLowerCase(Locale.ROOT)).distinct().count() == names.size(),
        "Use distinct participant names.");
    long cents = b.amount().movePointRight(2).longValueExact();
    check(cents >= names.size(), "Each share must be at least one paise.");
    long uid = owner(p);
    var key = new GeneratedKeyHolder();
    db.update(
        con -> {
          var ps =
              con.prepareStatement(
                  "INSERT INTO bills(owner,title,amount) VALUES(?,?,?)",
                  Statement.RETURN_GENERATED_KEYS);
          ps.setLong(1, uid);
          ps.setString(2, b.title().strip());
          ps.setBigDecimal(3, b.amount());
          return ps;
        },
        key);
    long billId = Objects.requireNonNull(key.getKey()).longValue();
    for (int i = 0; i < names.size(); i++) {
      long share = cents / names.size() + (i < cents % names.size() ? 1 : 0);
      db.update(
          "INSERT INTO shares(bill_id,friend,amount) VALUES(?,?,?)",
          billId,
          names.get(i),
          BigDecimal.valueOf(share, 2));
    }
  }

  @PutMapping("/shares/{id}")
  void settle(Principal p, @PathVariable long id, @Valid @RequestBody Settlement s) {
    found(
        db.update(
            "UPDATE shares SET settled=? WHERE id=? AND bill_id IN (SELECT id FROM bills WHERE"
                + " owner=?)",
            s.settled(),
            id,
            owner(p)));
  }

  @PostMapping("/demo")
  @Transactional
  void demo(Principal p) {
    long id =
        db.queryForObject(
            "SELECT id FROM accounts WHERE email=? FOR UPDATE", Long.class, p.getName());
    if (db.queryForObject("SELECT COUNT(*) FROM entries WHERE owner=?", Long.class, id) > 0)
      throw new ResponseStatusException(
          CONFLICT, "Use an account with an empty ledger for the demo.");
    LocalDate today = LocalDate.now(ZoneId.of("Asia/Kolkata"));
    insert(
        id,
        new Entry(
            "Demo · Monthly allowance",
            "income",
            "Allowance",
            new BigDecimal("6000"),
            today.withDayOfMonth(1)));
    insert(id, new Entry("Demo · Campus lunch", "expense", "Food", new BigDecimal("125"), today));
    insert(
        id,
        new Entry("Demo · Metro recharge", "expense", "Transport", new BigDecimal("250"), today));
    insert(id, new Entry("Demo · Lab notebook", "expense", "Study", new BigDecimal("80"), today));
    insert(
        id,
        new Entry(
            "Demo · Last month’s groceries",
            "expense",
            "Food",
            new BigDecimal("520"),
            today.withDayOfMonth(1).minusDays(1)));
  }
}
