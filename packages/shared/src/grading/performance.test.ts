import { describe, expect, it } from "vitest";
import { judgePerformance, mysqlRowsRead, pgRowsRead, MIN_ROWS_READ_FOR_SLOW } from "./performance.js";

// Real MySQL 8.0.46 output for problem 034 on 100,000 rows (trimmed index-condition text).
const MYSQL_RANGE = `-> Filter: (ledger_orders.amount >= 500.00)  (cost=1042 rows=771) (actual time=0.811..2.81 rows=1153 loops=1)
    -> Index range scan on ledger_orders using idx_status_created over (status = 'paid' AND '2025-01-01 00:00:00' <= created_at < '2025-04-01 00:00:00')  (cost=1042 rows=2314) (actual time=0.803..2.67 rows=2314 loops=1)`;
const MYSQL_ICP = `-> Filter: (ledger_orders.amount >= 500.00)  (cost=2385 rows=13029) (actual time=2.47..3.58 rows=1153 loops=1)
    -> Index lookup on ledger_orders using idx_status_created (status='paid'), with index condition: ((year(ledger_orders.created_at) = 2025))  (cost=2385 rows=39091) (actual time=2.47..3.45 rows=2314 loops=1)`;

describe("mysqlRowsRead", () => {
  it("counts access lines, not filters", () => {
    expect(mysqlRowsRead(MYSQL_RANGE)).toBe(2314);
  });
  it("uses the estimate when index condition pushdown hides the rows examined", () => {
    expect(mysqlRowsRead(MYSQL_ICP)).toBe(39091);
  });
  it("multiplies inner lookups by their loops and skips never-executed lines", () => {
    const tree = `-> Nested loop antijoin  (cost=10 rows=5) (actual time=0.1..1 rows=3 loops=1)
    -> Table scan on c  (cost=1 rows=100) (actual time=0.1..0.2 rows=100 loops=1)
    -> Single-row index lookup on o using PRIMARY (id=c.id)  (cost=0.25 rows=1) (actual time=0.01..0.01 rows=1 loops=100)
    -> Table scan on x  (cost=1 rows=50) (never executed)`;
    expect(mysqlRowsRead(tree)).toBe(200);
  });
  it("counts the pairs a hash join without a condition builds", () => {
    const tree = `-> Filter: (d2.order_date between (d1.order_date - interval 6 day) and d1.order_date)  (cost=3571 rows=0) (actual time=18.1..143 rows=6252 loops=1)
    -> Inner hash join (no condition)  (cost=3571 rows=0) (actual time=18..68.6 rows=980100 loops=1)
        -> Table scan on d2  (cost=2.5..2.5 rows=0) (actual time=0.00292..0.113 rows=990 loops=1)
        -> Hash
            -> Table scan on d1  (cost=2.5..2.5 rows=0) (actual time=17.9..18 rows=990 loops=1)`;
    expect(mysqlRowsRead(tree)).toBe(980100 + 990 + 990);
  });
  it("returns undefined when there is no access line", () => {
    expect(mysqlRowsRead("")).toBeUndefined();
    expect(mysqlRowsRead("-> Rows fetched before")).toBeUndefined();
  });
});

describe("pgRowsRead", () => {
  const plan = [
    {
      Plan: {
        "Node Type": "Sort",
        "Actual Rows": 10,
        "Actual Loops": 1,
        Plans: [
          {
            "Node Type": "Bitmap Heap Scan",
            "Actual Rows": 1871,
            "Rows Removed by Filter": 1941,
            "Actual Loops": 1,
            Plans: [{ "Node Type": "Bitmap Index Scan", "Actual Rows": 3812, "Actual Loops": 1 }],
          },
        ],
      },
    },
  ];
  it("adds filtered-out rows back and skips the bitmap index child", () => {
    expect(pgRowsRead(plan)).toBe(3812);
  });
  it("accepts the JSON as a string and multiplies by loops (parallel workers, nested loops)", () => {
    const p = [{ Plan: { "Node Type": "Parallel Seq Scan", "Actual Rows": 50, "Rows Removed by Filter": 950, "Actual Loops": 3 } }];
    expect(pgRowsRead(JSON.stringify(p))).toBe(3000);
  });
  it("returns undefined for junk", () => {
    expect(pgRowsRead("not json")).toBeUndefined();
    expect(pgRowsRead([])).toBeUndefined();
  });
});

describe("judgePerformance", () => {
  it("uses quick up to 3x, average up to 8x and slow past it by default", () => {
    const at = (n: number) => judgePerformance({ userRowsRead: n, referenceRowsRead: 1000 }).status;
    expect(at(1000)).toBe("fast");
    expect(at(3000)).toBe("fast");
    expect(at(3001)).toBe("average");
    expect(at(8000)).toBe("average");
    expect(at(8001)).toBe("slow");
    expect(judgePerformance({ userRowsRead: 5000, referenceRowsRead: 1000 }).message).toContain("counts fully");
  });
  it("is quick within the quick ratio and slow past the budget", () => {
    expect(judgePerformance({ userRowsRead: 4000, referenceRowsRead: 1000, budgetRatio: 5, quickRatio: 5 }).status).toBe("fast");
    expect(judgePerformance({ userRowsRead: 5000, referenceRowsRead: 1000, budgetRatio: 5, quickRatio: 5 }).status).toBe("fast");
    const slow = judgePerformance({ userRowsRead: 5001, referenceRowsRead: 1000, budgetRatio: 5, datasetRows: 100000 });
    expect(slow.status).toBe("slow");
    expect(slow.ratio).toBe(5);
    expect(slow.message).toContain("100,000 rows");
  });
  it("never calls a tiny read slow", () => {
    expect(judgePerformance({ userRowsRead: MIN_ROWS_READ_FOR_SLOW - 1, referenceRowsRead: 1, budgetRatio: 5 }).status).toBe("fast");
  });
  it("treats a timeout as slow and missing numbers as not measured", () => {
    expect(judgePerformance({ userTimedOut: true, timeoutMs: 10000 }).status).toBe("slow");
    expect(judgePerformance({ userRowsRead: 10 }).status).toBe("not_measured");
    expect(judgePerformance({ userRowsRead: 10, referenceRowsRead: 0 }).status).toBe("not_measured");
  });
});
